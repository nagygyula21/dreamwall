import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {imageSize} from './imageSize.js';
import {PromptsPage} from './promptsPage.js';
import {clearApiKey, lookupApiKey, storeApiKey} from './secret.js';
import {imageFolder} from './storage.js';

Gio._promisify(Gtk.FileDialog.prototype, 'open', 'open_finish');
Gio._promisify(Gtk.FileDialog.prototype, 'select_folder', 'select_folder_finish');

export default class DreamwallPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({
            title: _('General'),
            icon_name: 'preferences-system-symbolic',
        });

        const imageGroup = new Adw.PreferencesGroup({
            title: _('Image'),
            description: _('Size of the generated image and how it is placed on the screen'),
        });
        page.add(imageGroup);

        imageGroup.add(this._enumRow(settings, 'aspect-ratio', _('Aspect ratio'), [
            _('Same as screen'),
            _('Square (1:1)'),
            _('Widescreen (16:9)'),
            _('Widescreen (16:10)'),
            _('Ultrawide (21:9)'),
            _('Super ultrawide (32:9)'),
            _('Portrait (9:16)'),
        ]));

        const resolutionRow = this._enumRow(settings, 'resolution', _('Resolution'), [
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

        imageGroup.add(this._enumRow(settings, 'fit-mode', _('Fit to screen'), [
            _('Zoom'),
            _('Scaled'),
            _('Stretched'),
            _('Centered'),
            _('Tiled'),
            _('Spanned'),
        ]));

        const autoGroup = new Adw.PreferencesGroup({
            title: _('Automatic generation'),
            description: _('Uses the prompts marked for automatic generation, or the selected prompt if none is marked'),
        });
        page.add(autoGroup);

        const autoRow = new Adw.SwitchRow({title: _('Generate automatically')});
        settings.bind('auto-generate', autoRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(autoRow);

        const intervalRow = Adw.SpinRow.new_with_range(1, 10080, 1);
        intervalRow.title = _('Interval');
        intervalRow.subtitle = _('Minutes');
        settings.bind('auto-interval', intervalRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        autoGroup.add(intervalRow);

        const orderRow = this._enumRow(settings, 'auto-order', _('Prompt order'), [
            _('Sequential'),
            _('Random'),
        ]);
        autoGroup.add(orderRow);

        for (const row of [intervalRow, orderRow])
            settings.bind('auto-generate', row, 'sensitive', Gio.SettingsBindFlags.GET);

        const backendGroup = new Adw.PreferencesGroup({
            title: _('Generator'),
            description: _('The service that generates the images; set it up in its own section below'),
        });
        page.add(backendGroup);

        backendGroup.add(this._enumRow(settings, 'backend', _('Backend'), [
            'Cloudflare Workers AI',
            _('OpenAI-compatible'),
            'ComfyUI',
        ]));

        const cloudflareGroup = new Adw.PreferencesGroup({
            title: 'Cloudflare Workers AI',
            description: _('FLUX.1 schnell is the cheapest model, but it always generates square images'),
        });
        page.add(cloudflareGroup);
        cloudflareGroup.add(this._entryRow(settings, 'cloudflare-account-id', _('Account ID')));
        cloudflareGroup.add(this._apiKeyRow(window, 'cloudflare', _('API token')));
        cloudflareGroup.add(this._entryRow(settings, 'cloudflare-model', _('Model')));

        const openaiGroup = new Adw.PreferencesGroup({
            title: _('OpenAI-compatible'),
            description: _('Gemini, OpenAI, Pollinations, Open WebUI or any other service with an OpenAI-compatible image API'),
        });
        page.add(openaiGroup);
        openaiGroup.add(this._entryRow(settings, 'openai-url', _('API address')));
        openaiGroup.add(this._entryRow(settings, 'openai-model', _('Model')));
        openaiGroup.add(this._apiKeyRow(window, 'openai', _('API key')));

        const seedRow = new Adw.SwitchRow({
            title: _('Random seed'),
            subtitle: _('Needed by services that return the same image for the same prompt, such as Pollinations'),
        });
        settings.bind('openai-seed', seedRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        openaiGroup.add(seedRow);

        const comfyGroup = new Adw.PreferencesGroup({
            title: 'ComfyUI',
            description: _('Use a workflow exported in API format, with %prompt%, %width%, %height% and %seed% as placeholders'),
        });
        page.add(comfyGroup);
        comfyGroup.add(this._entryRow(settings, 'comfyui-url', _('Server address')));
        comfyGroup.add(this._workflowRow(window, settings));

        const storageGroup = new Adw.PreferencesGroup({
            title: _('Storage'),
            description: _('Generated images are saved here, and older ones are deleted automatically'),
        });
        page.add(storageGroup);

        storageGroup.add(this._folderRow(window, settings));

        const keepRow = Adw.SpinRow.new_with_range(1, 1000, 1);
        keepRow.title = _('Images to keep');
        keepRow.subtitle = _('Only images created by Dreamwall are deleted');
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
                window.add_toast(new Adw.Toast({title: key ? _('Saved to the keyring') : _('Removed from the keyring')}));
            } catch (e) {
                console.error(e);
                window.add_toast(new Adw.Toast({title: _('Could not access the keyring')}));
            }
        });
        return row;
    }

    _workflowRow(window, settings) {
        const row = new Adw.ActionRow({title: _('Workflow')});
        settings.bind('comfyui-workflow', row, 'subtitle', Gio.SettingsBindFlags.GET);

        row.add_suffix(this._button('document-open-symbolic', _('Choose workflow'), async () => {
            const filter = new Gtk.FileFilter({name: 'JSON'});
            filter.add_mime_type('application/json');
            const file = await this._choose(window, new Gtk.FileDialog({default_filter: filter}), 'open');
            if (file)
                settings.set_string('comfyui-workflow', file.get_path());
        }));
        return row;
    }

    _folderRow(window, settings) {
        const row = new Adw.ActionRow({title: _('Folder')});

        const resetButton = this._button('edit-undo-symbolic', _('Use the default folder'),
            () => settings.reset('image-folder'));
        row.add_suffix(resetButton);

        row.add_suffix(this._button('folder-open-symbolic', _('Choose folder'), async () => {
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

    _button(iconName, tooltip, callback) {
        const button = new Gtk.Button({
            icon_name: iconName,
            tooltip_text: tooltip,
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        button.connect('clicked', callback);
        return button;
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
