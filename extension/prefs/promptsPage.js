import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {CATEGORIES, buildPrompt} from '../prompts.js';
import {iconButton} from './iconButton.js';

export const PromptsPage = GObject.registerClass(
class PromptsPage extends Adw.PreferencesPage {
    constructor(settings) {
        super({title: 'Prompts', icon_name: 'document-edit-symbolic'});
        this._settings = settings;
        this._rows = [];

        this._group = new Adw.PreferencesGroup({
            title: 'Prompts',
            description: 'Combine a subject, style, mood and colors, or leave them empty and describe the image in your own words. The switch marks the prompts used for automatic generation.',
            header_suffix: iconButton('list-add-symbolic', 'Add prompt', () => this._add()),
        });
        this.add(this._group);
        this._rebuild();
    }

    _save() {
        this._settings.set_value('prompts', new GLib.Variant('aa{ss}', this._prompts));
    }

    _rebuild() {
        this._rows.forEach(row => this._group.remove(row));
        this._prompts = this._settings.get_value('prompts').deepUnpack();
        this._rows = this._prompts.map(prompt => this._createRow(prompt));
        this._rows.forEach(row => this._group.add(row));
    }

    _add() {
        this._prompts.push({name: 'New prompt'});
        this._save();
        this._rebuild();
        this._rows.at(-1).expanded = true;
    }

    _remove(prompt) {
        const index = this._prompts.indexOf(prompt);
        this._prompts.splice(index, 1);
        this._save();

        let active = this._settings.get_int('active-prompt');
        if (index < active)
            active--;
        this._settings.set_int('active-prompt', Math.min(active, this._prompts.length - 1));

        this._rebuild();
    }

    _move(prompt, offset) {
        const from = this._prompts.indexOf(prompt);
        const to = from + offset;
        [this._prompts[from], this._prompts[to]] = [this._prompts[to], this._prompts[from]];
        this._save();

        const active = this._settings.get_int('active-prompt');
        if (active === from)
            this._settings.set_int('active-prompt', to);
        else if (active === to)
            this._settings.set_int('active-prompt', from);

        this._rebuild();
    }

    _createRow(prompt) {
        const row = new Adw.ExpanderRow({
            title: prompt.name,
            subtitle: buildPrompt(prompt),
            use_markup: false,
        });
        const autoSwitch = new Gtk.Switch({
            active: prompt.auto === 'true',
            tooltip_text: 'Use for automatic generation',
            valign: Gtk.Align.CENTER,
        });
        autoSwitch.connect('notify::active', () => {
            prompt.auto = String(autoSwitch.active);
            this._save();
        });
        row.add_suffix(autoSwitch);

        const index = this._prompts.indexOf(prompt);
        const upButton = iconButton('go-up-symbolic', 'Move up', () => this._move(prompt, -1));
        upButton.sensitive = index > 0;
        row.add_suffix(upButton);
        const downButton = iconButton('go-down-symbolic', 'Move down', () => this._move(prompt, 1));
        downButton.sensitive = index < this._prompts.length - 1;
        row.add_suffix(downButton);

        const update = () => {
            row.title = prompt.name;
            row.subtitle = buildPrompt(prompt);
            this._save();
        };

        const nameRow = new Adw.EntryRow({title: 'Name', text: prompt.name});
        nameRow.connect('changed', () => {
            prompt.name = nameRow.text;
            update();
        });
        row.add_row(nameRow);

        for (const category of CATEGORIES) {
            const values = ['', ...category.options.map(([value]) => value)];
            const labels = ['–', ...category.options.map(([, label]) => label)];
            const combo = new Adw.ComboRow({
                title: category.title,
                model: Gtk.StringList.new(labels),
                selected: Math.max(values.indexOf(prompt[category.key] ?? ''), 0),
            });
            combo.connect('notify::selected', () => {
                prompt[category.key] = values[combo.selected];
                update();
            });
            row.add_row(combo);
        }

        const extraRow = new Adw.EntryRow({title: 'Your own description', text: prompt.extra ?? ''});
        extraRow.connect('changed', () => {
            prompt.extra = extraRow.text;
            update();
        });
        row.add_row(extraRow);

        const deleteRow = new Adw.ButtonRow({
            title: 'Delete prompt',
            sensitive: this._prompts.length > 1,
            css_classes: ['destructive-action'],
        });
        deleteRow.connect('activated', () => this._remove(prompt));
        row.add_row(deleteRow);

        return row;
    }
});
