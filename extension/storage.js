import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.File.prototype, 'delete_async');

export const DEFAULT_FOLDER = GLib.build_filenamev([GLib.get_user_data_dir(), 'dreamwall']);

const IMAGE_NAME = /^\d{8}-\d{6}\.\w+$/;

export function imageFolder(settings) {
    return settings.get_string('image-folder') || DEFAULT_FOLDER;
}

export async function listImages(folder, cancellable) {
    const enumerator = await folder.enumerate_children_async('standard::name',
        Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);

    const names = [];
    for (;;) {
        const infos = await enumerator.next_files_async(100, GLib.PRIORITY_DEFAULT, cancellable);
        if (infos.length === 0)
            break;
        names.push(...infos.map(info => info.get_name()).filter(name => IMAGE_NAME.test(name)));
    }
    return names.sort();
}

export function deleteImages(folder, names, cancellable) {
    return Promise.all(names.map(name => folder.get_child(name).delete_async(GLib.PRIORITY_DEFAULT, cancellable)));
}

export function setWallpaper(file, fitMode) {
    const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
    background.set_string('picture-options', fitMode);
    background.set_string('picture-uri', file.get_uri());
    background.set_string('picture-uri-dark', file.get_uri());
}
