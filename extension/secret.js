import Gio from 'gi://Gio';
import Secret from 'gi://Secret';

Gio._promisify(Secret, 'password_store', 'password_store_finish');
Gio._promisify(Secret, 'password_lookup', 'password_lookup_finish');
Gio._promisify(Secret, 'password_clear', 'password_clear_finish');

let schema = null;

function getSchema() {
    schema ??= new Secret.Schema('org.gnome.shell.extensions.dreamwall', Secret.SchemaFlags.NONE, {
        service: Secret.SchemaAttributeType.STRING,
    });
    return schema;
}

export function storeApiKey(service, key) {
    return Secret.password_store(getSchema(), {service}, Secret.COLLECTION_DEFAULT,
        `Dreamwall ${service} API key`, key, null);
}

export function lookupApiKey(service) {
    return Secret.password_lookup(getSchema(), {service}, null);
}

export function clearApiKey(service) {
    return Secret.password_clear(getSchema(), {service}, null);
}
