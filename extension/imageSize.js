const RATIOS = {
    '1:1': [1, 1],
    '16:9': [16, 9],
    '16:10': [16, 10],
    '21:9': [64, 27],
    '32:9': [32, 9],
    '9:16': [9, 16],
};

const HEIGHTS = {
    hd: 720,
    fullhd: 1080,
    qhd: 1440,
    uhd: 2160,
};

const roundTo16 = n => Math.round(n / 16) * 16;

export function imageSize(aspectRatio, resolution, screen) {
    const [rw, rh] = RATIOS[aspectRatio] ?? [screen.width, screen.height];
    const base = HEIGHTS[resolution];

    let width, height;
    if (rw > rh) {
        width = Math.max(base * 16 / 9, base * rw / rh);
        height = width * rh / rw;
    } else {
        width = base;
        height = base * rh / rw;
    }
    return {width: roundTo16(width), height: roundTo16(height)};
}
