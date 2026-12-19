const N_ = s => s;

export const CATEGORIES = [
    {key: 'subject', title: N_('Subject'), options: [
        ['mountains', N_('Mountains')],
        ['ocean', N_('Ocean')],
        ['forest', N_('Forest')],
        ['city skyline', N_('City')],
        ['outer space', N_('Space')],
        ['desert', N_('Desert')],
        ['flowers', N_('Flowers')],
        ['abstract shapes', N_('Abstract')],
    ]},
    {key: 'style', title: N_('Style'), options: [
        ['photorealistic', N_('Photo')],
        ['watercolor painting', N_('Watercolor')],
        ['oil painting', N_('Oil painting')],
        ['3D render', N_('3D render')],
        ['anime style', N_('Anime')],
        ['minimalist', N_('Minimalist')],
        ['pixel art', N_('Pixel art')],
    ]},
    {key: 'mood', title: N_('Mood'), options: [
        ['at sunrise', N_('Sunrise')],
        ['golden hour', N_('Golden hour')],
        ['at night', N_('Night')],
        ['foggy', N_('Foggy')],
        ['stormy', N_('Stormy')],
        ['dreamy', N_('Dreamy')],
    ]},
    {key: 'colors', title: N_('Colors'), options: [
        ['pastel colors', N_('Pastel')],
        ['vivid colors', N_('Vivid')],
        ['monochrome', N_('Monochrome')],
        ['warm colors', N_('Warm')],
        ['cool colors', N_('Cool')],
        ['dark tones', N_('Dark')],
    ]},
];

export function buildPrompt(prompt) {
    return [...CATEGORIES.map(c => prompt[c.key]), prompt.extra]
        .filter(Boolean)
        .join(', ');
}
