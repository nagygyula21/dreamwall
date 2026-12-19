import GLib from 'gi://GLib';

import {getBytes, postJson} from './http.js';

export async function generate(session, {baseUrl, token, model, seed, prompt, width, height}, cancellable) {
    const url = `${baseUrl.replace(/\/+$/, '')}/images/generations`;
    const body = {prompt, n: 1, size: `${width}x${height}`};
    if (model)
        body.model = model;
    if (seed)
        body.seed = Math.floor(Math.random() * 2 ** 31);

    const {status, json} = await postJson(session, url, token, body, cancellable);
    const image = json.data?.[0];
    if (!image)
        throw new Error(json.error?.message ?? json.detail ?? `HTTP ${status}`);

    if (image.b64_json)
        return GLib.base64_decode(image.b64_json);

    const imageUrl = GLib.Uri.resolve_relative(url, image.url, GLib.UriFlags.NONE);
    return getBytes(session, imageUrl, token, cancellable);
}
