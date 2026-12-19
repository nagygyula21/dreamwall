import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Soup from 'gi://Soup';
import St from 'gi://St';

import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import * as Cloudflare from './backends/cloudflare.js';
import * as ComfyUI from './backends/comfyui.js';
import * as OpenAI from './backends/openai.js';
import {imageSize} from './imageSize.js';
import {buildPrompt} from './prompts.js';
import {lookupApiKey} from './secret.js';
import {HistorySection} from './history.js';
import {deleteImages, imageFolder, listImages, setWallpaper} from './storage.js';

Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');

const STARTUP_DELAY = 30;

const now = () => Math.floor(GLib.get_real_time() / GLib.USEC_PER_SEC);

function pickRandom(indices, current) {
    const others = indices.filter(index => index !== current);
    const pool = others.length > 0 ? others : indices;
    return pool[Math.floor(Math.random() * pool.length)];
}

const DreamwallIndicator = GObject.registerClass(
class DreamwallIndicator extends PanelMenu.Button {
    _init(extension, settings) {
        super._init(0.0, _('Dreamwall'));
        this._settings = settings;

        this.add_child(new St.Icon({
            icon_name: 'image-x-generic-symbolic',
            style_class: 'system-status-icon',
        }));

        this._generateItem = new PopupMenu.PopupMenuItem(_('Generate New Wallpaper'));
        this._generateItem.connect('activate', () => extension.generate());
        this.menu.addMenuItem(this._generateItem);

        this._randomItem = new PopupMenu.PopupMenuItem(_('Generate with Random Prompt'));
        this._randomItem.connect('activate', () => extension.generateRandom());
        this.menu.addMenuItem(this._randomItem);

        this._promptsItem = new PopupMenu.PopupSubMenuMenuItem(_('Generate with'));
        this.menu.addMenuItem(this._promptsItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._history = new HistorySection(settings);
        this.menu.addMenuItem(this._history);
        this.menu.connectObject('open-state-changed', (_menu, open) => {
            if (open)
                this._history.refresh();
        }, this);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction(_('Settings'), () => extension.openPreferences());

        this._settings.connectObject(
            'changed::prompts', () => this._updatePrompts(extension),
            'changed::active-prompt', () => this._updatePrompts(extension),
            this);
        this._updatePrompts(extension);
    }

    _updatePrompts(extension) {
        const prompts = this._settings.get_value('prompts').deepUnpack();
        const active = this._settings.get_int('active-prompt');

        this._promptsItem.menu.removeAll();
        prompts.forEach((prompt, index) => {
            const item = this._promptsItem.menu.addAction(prompt.name, () => {
                this._settings.set_int('active-prompt', index);
                extension.generate();
            });
            item.setOrnament(index === active ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
        });
    }

    setBusy(busy) {
        this._generateItem.setSensitive(!busy);
        this._randomItem.setSensitive(!busy);
        this._promptsItem.setSensitive(!busy);
        this._generateItem.label.text = busy ? _('Generating…') : _('Generate New Wallpaper');
    }
});

export default class DreamwallExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._session = new Soup.Session();
        this._indicator = new DreamwallIndicator(this, this._settings);
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._settings.connectObject(
            'changed::auto-generate', () => this._scheduleAuto(),
            'changed::auto-interval', () => this._scheduleAuto(),
            'changed::last-generated', () => this._scheduleAuto(),
            this);
        this._scheduleAuto();
    }

    disable() {
        this._settings.disconnectObject(this);
        if (this._autoTimeout) {
            GLib.source_remove(this._autoTimeout);
            this._autoTimeout = null;
        }
        this._cancellable?.cancel();
        this._cancellable = null;
        this._session.abort();
        this._session = null;
        this._indicator.destroy();
        this._indicator = null;
        this._settings = null;
    }

    _scheduleAuto() {
        if (this._autoTimeout) {
            GLib.source_remove(this._autoTimeout);
            this._autoTimeout = null;
        }
        if (!this._settings.get_boolean('auto-generate'))
            return;

        const next = this._settings.get_int64('last-generated') + this._settings.get_uint('auto-interval') * 60;
        const delay = Math.max(next - now(), STARTUP_DELAY);
        this._autoTimeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, delay, () => {
            this._autoTimeout = null;
            this._settings.set_int64('last-generated', now());
            if (!this._cancellable) {
                this._selectAutoPrompt();
                this.generate();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _selectAutoPrompt() {
        const prompts = this._settings.get_value('prompts').deepUnpack();
        const candidates = prompts.flatMap((prompt, index) => prompt.auto === 'true' ? [index] : []);
        if (candidates.length === 0)
            return;

        const active = this._settings.get_int('active-prompt');
        const next = this._settings.get_string('auto-order') === 'random'
            ? pickRandom(candidates, active)
            : candidates.find(index => index > active) ?? candidates[0];
        this._settings.set_int('active-prompt', next);
    }

    generateRandom() {
        if (this._cancellable)
            return;

        const prompts = this._settings.get_value('prompts').deepUnpack();
        this._settings.set_int('active-prompt',
            pickRandom(prompts.map((_prompt, index) => index), this._settings.get_int('active-prompt')));
        this.generate();
    }

    async generate() {
        if (this._cancellable)
            return;

        const cancellable = new Gio.Cancellable();
        this._cancellable = cancellable;
        this._indicator.setBusy(true);

        try {
            const image = await this._requestImage({prompt: this._activePrompt(), ...this._imageSize()}, cancellable);
            const file = await this._saveImage(image, cancellable);
            setWallpaper(file, this._settings.get_string('fit-mode'));
            this._settings.set_int64('last-generated', now());
            await this._removeOldImages(cancellable);
        } catch (e) {
            if (!cancellable.is_cancelled())
                Main.notifyError(_('Dreamwall'), e.message);
        } finally {
            if (this._cancellable === cancellable) {
                this._cancellable = null;
                this._indicator.setBusy(false);
            }
        }
    }

    _activePrompt() {
        const prompts = this._settings.get_value('prompts').deepUnpack();
        const prompt = buildPrompt(prompts[this._settings.get_int('active-prompt')] ?? prompts[0] ?? {});
        if (!prompt)
            throw new Error(_('The selected prompt is empty'));
        return prompt;
    }

    _imageSize() {
        return imageSize(this._settings.get_string('aspect-ratio'),
            this._settings.get_string('resolution'), Main.layoutManager.primaryMonitor);
    }

    async _requestImage(request, cancellable) {
        switch (this._settings.get_string('backend')) {
        case 'cloudflare': {
            const accountId = this._settings.get_string('cloudflare-account-id');
            const token = await lookupApiKey('cloudflare');
            if (!accountId || !token)
                throw new Error(_('Set the Cloudflare account ID and API token in the settings'));
            const model = this._settings.get_string('cloudflare-model');
            return Cloudflare.generate(this._session, {accountId, token, model, ...request}, cancellable);
        }
        case 'openai': {
            const baseUrl = this._settings.get_string('openai-url');
            if (!baseUrl)
                throw new Error(_('Set the API address in the settings'));
            const token = await lookupApiKey('openai');
            const model = this._settings.get_string('openai-model');
            const seed = this._settings.get_boolean('openai-seed');
            return OpenAI.generate(this._session, {baseUrl, token, model, seed, ...request}, cancellable);
        }
        case 'comfyui': {
            const baseUrl = this._settings.get_string('comfyui-url');
            const workflowPath = this._settings.get_string('comfyui-workflow');
            if (!workflowPath)
                throw new Error(_('Choose a ComfyUI workflow in the settings'));
            return ComfyUI.generate(this._session, {baseUrl, workflowPath, ...request}, cancellable);
        }
        default:
            throw new Error(_('Unknown backend'));
        }
    }

    _imageDir() {
        return Gio.File.new_for_path(imageFolder(this._settings));
    }

    async _saveImage(bytes, cancellable) {
        const dir = this._imageDir();
        GLib.mkdir_with_parents(dir.get_path(), 0o755);

        const [type] = Gio.content_type_guess(null, bytes);
        const extension = type.split('/')[1] ?? 'img';
        const file = dir.get_child(`${GLib.DateTime.new_now_local().format('%Y%m%d-%H%M%S')}.${extension}`);
        await file.replace_contents_bytes_async(new GLib.Bytes(bytes), null, false,
            Gio.FileCreateFlags.NONE, cancellable);
        return file;
    }

    async _removeOldImages(cancellable) {
        const dir = this._imageDir();
        const names = await listImages(dir, cancellable);
        const old = names.slice(0, Math.max(names.length - this._settings.get_uint('keep-images'), 0));
        await deleteImages(dir, old, cancellable);
    }
}
