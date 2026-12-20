export const CATEGORIES = [
    {key: 'subject', title: 'Subject', options: [
        ['mountains', 'Mountains'],
        ['ocean', 'Ocean'],
        ['forest', 'Forest'],
        ['city skyline', 'City'],
        ['outer space', 'Space'],
        ['desert', 'Desert'],
        ['flowers', 'Flowers'],
        ['abstract shapes', 'Abstract'],
    ]},
    {key: 'style', title: 'Style', options: [
        ['photorealistic', 'Photo'],
        ['watercolor painting', 'Watercolor'],
        ['oil painting', 'Oil painting'],
        ['3D render', '3D render'],
        ['anime style', 'Anime'],
        ['minimalist', 'Minimalist'],
        ['pixel art', 'Pixel art'],
    ]},
    {key: 'mood', title: 'Mood', options: [
        ['at sunrise', 'Sunrise'],
        ['golden hour', 'Golden hour'],
        ['at night', 'Night'],
        ['foggy', 'Foggy'],
        ['stormy', 'Stormy'],
        ['dreamy', 'Dreamy'],
    ]},
    {key: 'colors', title: 'Colors', options: [
        ['pastel colors', 'Pastel'],
        ['vivid colors', 'Vivid'],
        ['monochrome', 'Monochrome'],
        ['warm colors', 'Warm'],
        ['cool colors', 'Cool'],
        ['dark tones', 'Dark'],
    ]},
];

export function buildPrompt(prompt) {
    return [...CATEGORIES.map(c => prompt[c.key]), prompt.extra]
        .filter(Boolean)
        .join(', ');
}
