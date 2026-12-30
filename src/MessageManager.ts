import browser from 'webextension-polyfill';
import type { Runtime } from 'webextension-polyfill';

const getUniqueId = (
    (id: number) => () =>
        id++
)(0);

interface RpcRequest {
    id: number;
    name: string;
    msg: unknown;
}

interface RpcResponse {
    id: number;
    msg: unknown;
}

function isRpcResponse(obj: unknown): obj is RpcResponse {
    return typeof obj === 'object' && obj !== null && typeof (obj as { id?: unknown }).id === 'number' && 'msg' in obj;
}

function isRpcRequest(obj: unknown): obj is RpcRequest {
    return isRpcResponse(obj) && typeof (obj as { name?: unknown }).name === 'string';
}

/**
 * Typed request/response message router over a single WebExtension `Runtime.Port`.
 */
export default class MessageManager<T extends { [K in keyof T]: (msg: any) => any }> {
    private pending = new Map<number, { resolve: (value: any) => void; reject: (reason: unknown) => void }>();

    constructor(private port: Runtime.Port) {
        port.onMessage.addListener(response => {
            if (isRpcResponse(response) && !('name' in response)) {
                const entry = this.pending.get(response.id);
                if (entry) {
                    this.pending.delete(response.id);
                    entry.resolve(response.msg);
                }
            }
        });
        port.onDisconnect.addListener(() => {
            const err = new Error('Message port disconnected');
            for (const entry of this.pending.values()) {
                entry.reject(err);
            }
            this.pending.clear();
        });
    }

    sendMessage<K extends keyof T>(handlerName: K, msg: Parameters<T[K]>[0]): Promise<ReturnType<T[K]>> {
        const id = getUniqueId();
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            try {
                this.port.postMessage({ id, name: String(handlerName), msg });
            } catch (err) {
                this.pending.delete(id);
                reject(err);
            }
        });
    }

    registerHandler<K extends keyof T>(handlerName: K, fn: T[K]): void {
        const name = String(handlerName);
        this.port.onMessage.addListener(request => {
            if (isRpcRequest(request) && request.name === name) {
                const res = fn(request.msg);
                try {
                    this.port.postMessage({ id: request.id, msg: res });
                } catch {
                    // Port disconnected before response could be posted.
                }
            }
        });
    }
}

/**
 * Auto-reconnecting port client for MV3 content scripts.
 * Lazily opens a port, resets when the background service worker suspends,
 * and retries once transparently on disconnect.
 */
export class ReconnectingClient<T extends { [K in keyof T]: (msg: any) => any }> {
    private port: Runtime.Port | null = null;
    private mm: MessageManager<T> | null = null;

    private ensureClient(): MessageManager<T> {
        if (this.mm) {
            return this.mm;
        }
        const port = browser.runtime.connect();
        this.port = port;
        this.mm = new MessageManager<T>(port);
        port.onDisconnect.addListener(() => {
            if (this.port === port) {
                this.port = null;
                this.mm = null;
            }
        });
        return this.mm;
    }

    async sendMessage<K extends keyof T>(handlerName: K, msg: Parameters<T[K]>[0]): Promise<ReturnType<T[K]>> {
        try {
            return await this.ensureClient().sendMessage(handlerName, msg);
        } catch {
            // Reset and retry once in case Chrome suspended the MV3 service worker.
            this.port = null;
            this.mm = null;
            return await this.ensureClient().sendMessage(handlerName, msg);
        }
    }
}
