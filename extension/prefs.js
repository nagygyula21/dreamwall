import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {imageSize} from './imageSize.js';
import {iconButton} from './prefs/iconButton.js';
import {PromptsPage} from './prefs/promptsPage.js';
import {clearApiKey, lookupApiKey, storeApiKey} from './secret.js';
import {imageFolder} from './storage.js';

Gio._promisify(Gtk.FileDialog.prototype, 'open', 'open_finish');
Gio._promisify(Gtk.FileDialog.prototype, 'select_folder', 'select_folder_finish');

export default class DreamwallPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'preferences-system-symbolic',
        });

        const imageGroup = new Adw.PreferencesGroup({
            title: 'Image',
            description: 'Size of the generated image and how it is placed on the screen',
        });
        page.add(imageGroup);

        imageGroup.add(this._enumRow(settings, 'aspect-ratio', 'Aspect ratio', [
            'Same as screen',
            'Square (1:1)',
            'Widescreen (16:9)',
            'Widescreen (16:10)',
            'Ultrawide (21:9)',
            'Super ultrawide (32:9)',
            'Portrait (9:16)',
        ]));

        const resolutionRow = this._enumRow(settings, 'resolution', 'Resolution', [
            'HD',
            'Full HD',
            'QHD',
            '4K UHD',
        ]);
        const updateSize = () => {
            const {width, height} = imageSize(settings.get_string('aspect-ratio'),
                settings.get_string('resolution'), this._screenSize());
            resolutionRow.subtitle = `${width} × ${height}`;
        };
        settings.connect('changed::aspect-ratio', updateSize);
        settings.connect('changed::resolution', updateSize);
        updateSize();
        imageGroup.add(resolutionRow);

        imageGroup.add(this._enumRow(settings, 'fit-mode', 'Fit to screen', [
            'Zoom',
            'Scaled',
            'Stretched',
            'Centered',
            'Tiled',
            'Spanned',
        ]));

        const autoGroup = new Adw.PreferencesGroup({
            title: 'Automatic generation',
            description: 'Uses the prompts marked for automatic generation, or the selected prompt if none is marked',
        });
        page.add(autoGroup);

        const autoRow = new Adw.SwitchRow({title: 'Generate automatically'});
        settings.bind('auto-generate', autoRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoRow);

        const intervalRow = Adw.SpinRow.new_with_range(1, 10080, 1);
        intervalRow.title = 'Interval';
        intervalRow.subtitle = 'Minutes';
        settings.bind('auto-interval', intervalRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(intervalRow);

        const orderRow = this._enumRow(settings, 'auto-order', 'Prompt order', [
            'Sequential',
            'Random',
        ]);
        autoGroup.add(orderRow);

        for (const row of [intervalRow, orderRow])
            settings.bind('auto-generate', row, 'sensitive', Gio.SettingsBindFlags.GET);

        const backendGroup = new Adw.PreferencesGroup({
            title: 'Generator',
            description: 'The service that generates the images; set it up in its own section below',
        });
        page.add(backendGroup);

        backendGroup.add(this._enumRow(settings, 'backend', 'Backend', [
            'Cloudflare Workers AI',
            'OpenAI-compatible',
            'ComfyUI',
        ]));

        const cloudflareGroup = new Adw.PreferencesGroup({
            title: 'Cloudflare Workers AI',
            description: 'FLUX.1 schnell is the cheapest model, but it always generates square images',
        });
        page.add(cloudflareGroup);
        cloudflareGroup.add(this._entryRow(settings, 'cloudflare-account-id', 'Account ID'));
        cloudflareGroup.add(this._apiKeyRow(window, 'cloudflare', 'API token'));
        cloudflareGroup.add(this._entryRow(settings, 'cloudflare-model', 'Model'));

        const openaiGroup = new Adw.PreferencesGroup({
            title: 'OpenAI-compatible',
            description: 'Gemini, OpenAI, Pollinations, Open WebUI or any other service with an OpenAI-compatible image API',
        });
        page.add(openaiGroup);
        openaiGroup.add(this._entryRow(settings, 'openai-url', 'API address'));
        openaiGroup.add(this._entryRow(settings, 'openai-model', 'Model'));
        openaiGroup.add(this._apiKeyRow(window, 'openai', 'API key'));

        const seedRow = new Adw.SwitchRow({
            title: 'Random seed',
            subtitle: 'Needed by services that return the same image for the same prompt, such as Pollinations',
        });
        settings.bind('openai-seed', seedRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        openaiGroup.add(seedRow);

        const comfyGroup = new Adw.PreferencesGroup({
            title: 'ComfyUI',
            description: 'Use a workflow exported in API format, with %prompt%, %width%, %height% and %seed% as placeholders',
        });
        page.add(comfyGroup);
        comfyGroup.add(this._entryRow(settings, 'comfyui-url', 'Server address'));
        comfyGroup.add(this._workflowRow(window, settings));

        const storageGroup = new Adw.PreferencesGroup({
            title: 'Storage',
            description: 'Generated images are saved here, and older ones are deleted automatically',
        });
        page.add(storageGroup);

        storageGroup.add(this._folderRow(window, settings));

        const keepRow = Adw.SpinRow.new_with_range(1, 1000, 1);
        keepRow.title = 'Images to keep';
        keepRow.subtitle = 'Only images created by Dreamwall are deleted';
        settings.bind('keep-images', keepRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        storageGroup.add(keepRow);

        window.add(page);
        window.add(new PromptsPage(settings));
    }

    _apiKeyRow(window, service, title) {
        const row = new Adw.PasswordEntryRow({title, show_apply_button: true});

        lookupApiKey(service)
            .then(key => row.set_text(key ?? ''))
            .catch(e => console.error(e));

        row.connect('apply', async () => {
            const key = row.text.trim();
            try {
                if (key)
                    await storeApiKey(service, key);
                else
                    await clearApiKey(service);
                window.add_toast(new Adw.Toast({title: key ? 'Saved to the keyring' : 'Removed from the keyring'}));
            } catch (e) {
                console.error(e);
                window.add_toast(new Adw.Toast({title: 'Could not access the keyring'}));
            }
        });
        return row;
    }

    _workflowRow(window, settings) {
        const row = new Adw.ActionRow({title: 'Workflow'});
        settings.bind('comfyui-workflow', row, 'subtitle', Gio.SettingsBindFlags.GET);

        row.add_suffix(iconButton('document-open-symbolic', 'Choose workflow', async () => {
            const filter = new Gtk.FileFilter({name: 'JSON'});
            filter.add_mime_type('application/json');
            const file = await this._choose(window, new Gtk.FileDialog({default_filter: filter}), 'open');
            if (file)
                settings.set_string('comfyui-workflow', file.get_path());
        }));
        return row;
    }

    _folderRow(window, settings) {
        const row = new Adw.ActionRow({title: 'Folder'});

        const resetButton = iconButton('edit-undo-symbolic', 'Use the default folder',
            () => settings.reset('image-folder'));
        row.add_suffix(resetButton);

        row.add_suffix(iconButton('folder-open-symbolic', 'Choose folder', async () => {
            const folder = await this._choose(window, new Gtk.FileDialog(), 'select_folder');
            if (folder)
                settings.set_string('image-folder', folder.get_path());
        }));

        const update = () => {
            row.subtitle = imageFolder(settings);
            resetButton.sensitive = settings.get_string('image-folder') !== '';
        };
        settings.connect('changed::image-folder', update);
        update();
        return row;
    }

    async _choose(window, dialog, method) {
        try {
            return await dialog[method](window, null);
        } catch (e) {
            if (!e.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED))
                console.error(e);
            return null;
        }
    }

    _screenSize() {
        const monitor = Gdk.Display.get_default().get_monitors().get_item(0);
        return monitor?.get_geometry() ?? {width: 16, height: 9};
    }

    _entryRow(settings, key, title) {
        const row = new Adw.EntryRow({title});
        settings.bind(key, row, 'text', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _enumRow(settings, key, title, labels) {
        const row = new Adw.ComboRow({
            title,
            model: Gtk.StringList.new(labels),
            selected: settings.get_enum(key),
        });
        row.connect('notify::selected', () => settings.set_enum(key, row.selected));
        return row;
    }
}
