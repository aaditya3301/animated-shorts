// Which brand a platform call is for. Every brand (a channel profile in data/channels) has its own YouTube and
// Instagram login. Callers wrap work in withAccount(brandId, fn); the connectors then read and write that
// brand's tokens. The original brand "main" keeps the original secret names, so existing logins keep working.
import {AsyncLocalStorage} from 'node:async_hooks';

const als = new AsyncLocalStorage();

export const DEFAULT_ACCOUNT = 'main';
export const currentAccount = () => als.getStore() || DEFAULT_ACCOUNT;
export const withAccount = (id, fn) => als.run(String(id || DEFAULT_ACCOUNT), fn);
/** e.g. scopedKey('youtube-token') -> 'youtube-token' for main, 'youtube-token.paisa-explained' for another brand */
export const scopedKey = (base, account = currentAccount()) => (account === DEFAULT_ACCOUNT ? base : `${base}.${account}`);
