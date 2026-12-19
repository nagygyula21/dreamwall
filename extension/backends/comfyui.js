import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {getBytes, getJson, postJson} from './http.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

const POLL_INTERVAL = 1000;

function wait(ms, cancellable) {
    return new Promise((resolve, reject) => {
        let handlerId = 0;
        const sourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            cancellable.disconnect(handlerId);
            resolve();
            return GLib.SOURCE_REMOVE;
        });
        handlerId = cancellable.connect(() => {
            GLib.source_remove(sourceId);
            reject(new GLib.Error(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED, 'Operation was cancelled'));
        });
    });
}

function fillWorkflow(text, {prompt, width, height}) {
    const values = {
        '"%width%"': width,
        '"%height%"': height,
        '"%seed%"': Math.floor(Math.random() * 2 ** 32),
        '%prompt%': JSON.stringify(prompt).slice(1, -1),
    };
    return JSON.parse(text.replace(/"%(?:width|height|seed)%"|%prompt%/g, match => values[match]));
}

export async function generate(session, {baseUrl, workflowPath, prompt, width, height}, cancellable) {
    const url = baseUrl.replace(/\/+$/, '');
    const [contents] = await Gio.File.new_for_path(workflowPath).load_contents_async(cancellable);
    const workflow = fillWorkflow(new TextDecoder().decode(contents), {prompt, width, height});

    const {status, json} = await postJson(session, `${url}/prompt`, null, {prompt: workflow}, cancellable);
    if (!json.prompt_id)
        throw new Error(json.error?.message ?? `HTTP ${status}`);

    for (;;) {
        await wait(POLL_INTERVAL, cancellable);
        const history = await getJson(session, `${url}/history/${json.prompt_id}`, null, cancellable);
        const entry = history[json.prompt_id];
        if (!entry)
            continue;
        if (entry.status?.status_str === 'error')
            throw new Error('ComfyUI could not run the workflow');

        const image = Object.values(entry.outputs).flatMap(output => output.images ?? [])[0];
        if (!image)
            throw new Error('The workflow has no image output');

        const query = ['filename', 'subfolder', 'type']
            .map(key => `${key}=${encodeURIComponent(image[key] ?? '')}`)
            .join('&');
        return getBytes(session, `${url}/view?${query}`, null, cancellable);
    }
}
