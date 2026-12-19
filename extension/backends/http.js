import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');

function createMessage(method, url, token) {
    const message = Soup.Message.new(method, url);
    if (!message)
        throw new Error(`Invalid URL: ${url}`);
    if (token)
        message.request_headers.append('Authorization', `Bearer ${token}`);
    return message;
}

export async function postJson(session, url, token, body, cancellable) {
    const message = createMessage('POST', url, token);
    const data = new TextEncoder().encode(JSON.stringify(body));
    message.set_request_body_from_bytes('application/json', new GLib.Bytes(data));

    const response = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
    try {
        return {status: message.status_code, json: JSON.parse(new TextDecoder().decode(response.toArray()))};
    } catch {
        return {status: message.status_code, json: {}};
    }
}

export async function getBytes(session, url, token, cancellable) {
    const message = createMessage('GET', url, token);
    const response = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
    if (message.status_code !== Soup.Status.OK)
        throw new Error(`HTTP ${message.status_code}`);
    return response.toArray();
}

export async function getJson(session, url, token, cancellable) {
    const data = await getBytes(session, url, token, cancellable);
    return JSON.parse(new TextDecoder().decode(data));
}
