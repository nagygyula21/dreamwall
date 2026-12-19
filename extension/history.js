import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {deleteImages, imageFolder, listImages, setWallpaper} from './storage.js';

Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(GdkPixbuf.Pixbuf, 'new_from_stream_at_scale_async', 'new_from_stream_finish');

const PREVIEW_WIDTH = 320;
const PREVIEW_HEIGHT = 180;

function report(e) {
    if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED) &&
        !e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
        console.error(e);
}

function formatName(name) {
    const [, y, mo, d, h, mi, s] = name.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/).map(Number);
    return GLib.DateTime.new_local(y, mo, d, h, mi, s).format('%x %X');
}

function cropToPreview(pixbuf) {
    const width = Math.min(pixbuf.width, Math.round(pixbuf.height * PREVIEW_WIDTH / PREVIEW_HEIGHT));
    const height = Math.min(pixbuf.height, Math.round(pixbuf.width * PREVIEW_HEIGHT / PREVIEW_WIDTH));
    const x = Math.floor((pixbuf.width - width) / 2);
    const y = Math.floor((pixbuf.height - height) / 2);
    return pixbuf.new_subpixbuf(x, y, width, height).copy();
}

export class HistorySection extends PopupMenu.PopupMenuSection {
    constructor(settings) {
        super();
        this._settings = settings;
        this._background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._cancellable = new Gio.Cancellable();
        this._previewSerial = 0;

        this._preview = new St.Widget({
            width: PREVIEW_WIDTH,
            height: PREVIEW_HEIGHT,
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            content_gravity: Clutter.ContentGravity.RESIZE_ASPECT,
        });
        this._previewItem = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        this._previewItem.add_child(this._preview);
        this.addMenuItem(this._previewItem);

        this._historyItem = new PopupMenu.PopupSubMenuMenuItem(_('History'));
        this.addMenuItem(this._historyItem);

        this.addAction(_('Clear History'), () => this._clear().catch(report));
        this.addAction(_('Open Wallpaper Folder'), () => this._openFolder());
    }

    destroy() {
        this._cancellable.cancel();
        super.destroy();
    }

    _folder() {
        return Gio.File.new_for_path(imageFolder(this._settings));
    }

    async refresh() {
        const current = this._background.get_string('picture-uri');
        this._showPreview(Gio.File.new_for_uri(current));

        const folder = this._folder();
        let names = [];
        try {
            names = await listImages(folder, this._cancellable);
        } catch (e) {
            report(e);
        }
        if (this._cancellable.is_cancelled())
            return;

        this._historyItem.menu.removeAll();
        this._historyItem.visible = names.length > 0;
        for (const name of names.reverse()) {
            const file = folder.get_child(name);
            const item = this._historyItem.menu.addAction(formatName(name),
                () => setWallpaper(file, this._settings.get_string('fit-mode')));
            item.setOrnament(file.get_uri() === current ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
            item.connect('notify::active', () => {
                if (item.active)
                    this._showPreview(file);
            });
        }
    }

    async _showPreview(file) {
        const serial = ++this._previewSerial;
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);

        try {
            const stream = await file.read_async(GLib.PRIORITY_DEFAULT, this._cancellable);
            const pixbuf = cropToPreview(await GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(
                stream, PREVIEW_WIDTH * scaleFactor, -1, true, this._cancellable));
            if (serial !== this._previewSerial)
                return;

            const content = St.ImageContent.new_with_preferred_size(pixbuf.width, pixbuf.height);
            content.set_bytes(
                global.stage.context.get_backend().get_cogl_context(),
                pixbuf.read_pixel_bytes(),
                pixbuf.has_alpha ? Cogl.PixelFormat.RGBA_8888 : Cogl.PixelFormat.RGB_888,
                pixbuf.width,
                pixbuf.height,
                pixbuf.rowstride);
            this._preview.content = content;
            this._previewItem.visible = true;
        } catch (e) {
            if (serial === this._previewSerial && !this._cancellable.is_cancelled())
                this._previewItem.visible = false;
            report(e);
        }
    }

    async _clear() {
        const folder = this._folder();
        const current = this._background.get_string('picture-uri');
        const names = await listImages(folder, this._cancellable);
        await deleteImages(folder, names.filter(name => folder.get_child(name).get_uri() !== current),
            this._cancellable);
    }

    _openFolder() {
        const folder = this._folder();
        GLib.mkdir_with_parents(folder.get_path(), 0o755);
        try {
            Gio.app_info_launch_default_for_uri(folder.get_uri(), global.create_app_launch_context(0, -1));
        } catch (e) {
            console.error(e);
        }
    }
}
