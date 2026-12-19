import GLib from 'gi://GLib';

import {postJson} from './http.js';

const SQUARE_ONLY_MODELS = ['@cf/black-forest-labs/flux-1-schnell'];

export async function generate(session, {accountId, token, model, prompt, width, height}, cancellable) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
    const body = SQUARE_ONLY_MODELS.includes(model) ? {prompt} : {prompt, width, height};
    const {status, json} = await postJson(session, url, token, body, cancellable);
    if (!json.success)
        throw new Error(json.errors?.[0]?.message ?? `HTTP ${status}`);

    return GLib.base64_decode(json.result.image);
}
