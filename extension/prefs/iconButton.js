import Gtk from 'gi://Gtk';

export function iconButton(iconName, tooltip, callback) {
    const button = new Gtk.Button({
        icon_name: iconName,
        tooltip_text: tooltip,
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    button.connect('clicked', callback);
    return button;
}
