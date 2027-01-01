// MSI VIGOR GK70 RED, tested HID 0D22:0B70, S2669V27 (European ISO).
// Only live lighting (42/4A/4C) and state / firmware queries (4B/B0). Never erase, save or write profiles.
export function Name() {
    return "MSI VIGOR GK70 RED";
}
export function VendorId() {
    return 0x0d22;
}
export function ProductId() {
    return 0x0b70;
}
export function Publisher() {
    return "hal0000";
}
export function DeviceType() {
    return "keyboard";
}
export function Size() {
    return [18, 6];
}
export function ImageUrl() {
    return "https://assets.signalrgb.com/devices/default/keyboards/tkl-keyboard-render.png";
}
export function Validate(ep) {
    return ep.interface === 1 && ep.usage_page === 1 && ep.usage === 0x80;
}
/* global gkMode:readonly */
export function ControllableParameters() {
    return [
        {
            property: "gkMode",
            group: "lighting",
            label: "Lighting Mode",
            type: "combobox",
            description:
                "Per-key follows the ISO layout. Single color follows the center key for faster updates.",
            values: ["Per-key", "Single color"],
            default: "Per-key"
        }
    ];
}

// The EU controller has six scan rows. Enter uses its own ISO address.
const names = [],
    positions = [],
    ids = [];
function row(y, labels, xs, addresses) {
    const keys = labels.split("|");
    for (let i = 0; i < keys.length; i++) {
        names.push(keys[i]);
        positions.push([xs[i], y]);
        ids.push(addresses[i]);
    }
}
row(
    0,
    "Esc|F1|F2|F3|F4|F5|F6|F7|F8|F9|F10|F11|F12|Print Screen|Scroll Lock|Pause",
    [0, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17],
    [5, 17, 23, 29, 35, 41, 47, 53, 59, 71, 77, 83, 89, 95, 101, 107]
);
row(
    1,
    "Grave|1|2|3|4|5|6|7|8|9|0|-|=|Backspace|Insert|Home|Page Up",
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17],
    [4, 10, 16, 22, 28, 34, 40, 46, 52, 58, 64, 70, 76, 88, 94, 100, 106]
);
row(
    2,
    "Tab|Q|W|E|R|T|Y|U|I|O|P|[|]|Delete|End|Page Down",
    [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17],
    [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 93, 99, 105]
);
row(
    3,
    "CapsLock|A|S|D|F|G|H|J|K|L|;|'|\\|Enter",
    [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
    [2, 8, 14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 74, 81]
);
row(
    4,
    "Left Shift|ISO Backslash|Z|X|C|V|B|N|M|,|.|/|Right Shift|Up",
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 16],
    [1, 7, 13, 19, 25, 31, 37, 43, 49, 55, 61, 67, 79, 97]
);
row(
    5,
    "Left Ctrl|Left Win|Left Alt|Space|Right Alt|Fn|Menu|Right Ctrl|Left|Down|Right",
    [0, 1, 3, 6, 10, 11, 12, 14, 15, 16, 17],
    [0, 6, 12, 30, 60, 66, 72, 78, 90, 96, 102]
);
export function LedNames() {
    return names;
}
export function LedPositions() {
    return positions;
}

function xor(a) {
    let v = 0;
    for (let i = 0; i < a.length; i++) v ^= a[i];
    return v;
}

// Each command is split across feature reports with ID 1 and seven payload bytes.
// Wait for one complete, matching reply before sending another command.
function reply(op, size) {
    const bytes = [];
    for (let i = 0; i < 10; i++) {
        const part = device.get_report([1], 9);
        if (!part || !part.length || (!bytes.length && part[0] === 0)) {
            device.pause(1);
            continue;
        }
        for (let j = 0; j < part.length; j++) bytes.push(part[j]);
        if (bytes[0] !== 0xed || bytes[1] !== size + 3 || bytes[2] !== op || bytes[3] !== 0) break;
        if (bytes.length >= size + 5) {
            bytes.length = size + 5;
            if (xor(bytes) === 0) return bytes.slice(4, -1);
            break;
        }
    }
    throw new Error("Missing or invalid reply to 0x" + op.toString(16));
}

function command(op, data, size = 0) {
    const m = [0xea, data.length + 2, op].concat(data);
    m.push(xor(m));
    for (let i = 0; i < m.length; i += 7) {
        device.send_report([1].concat(m.slice(i, i + 7)), 8);
        device.pause(20);
    }
    return reply(op, size);
}

// The eight-byte volatile 0x42 key command needs two reports.
// Reuse both buffers and poll for the acknowledgement without a fixed frame delay.
const head = [1, 0xea, 6, 0x42, 0, 0, 0, 0];
const tail = [1, 0, 0, 0, 0, 0, 0, 0];
function sendKey(id, color) {
    head[4] = id;
    head[5] = color >>> 16;
    head[6] = (color >>> 8) & 255;
    head[7] = color & 255;
    tail[1] = 0xea ^ 6 ^ 0x42 ^ id ^ head[5] ^ head[6] ^ head[7];
    device.send_report(head, 8);
    device.send_report(tail, 8);
    for (let i = 0; i < 8; i++) {
        const r = device.get_report([1], 9);
        if (r && r.length && r[0] !== 0) {
            if (r[0] === 0xed && r[1] === 3 && r[2] === 0x42 && r[3] === 0 && r[4] === 0xac) return;
            break;
        }
        device.pause(1);
    }
    throw new Error("No valid lighting acknowledgement for key " + id);
}

// Packed 24-bit values double as the dirty check. -1 also forces a full refresh on mode changes.
const last = new Int32Array(ids.length).fill(-1);
let saved = null,
    running = false,
    whole = false,
    cursor = 0,
    started = 0,
    lastFull = -1;
let scans = 0,
    writes = 0,
    activeMs = 0,
    scanStart = 0;
const toFile = { toFile: true };

function rgb(x, y) {
    const c = device.color(x, y);
    return ((c[0] & 255) << 16) | ((c[1] & 255) << 8) | (c[2] & 255);
}
function setAll(color) {
    command(0x4c, [color >>> 16, (color >>> 8) & 255, color & 255, 10, 0]);
    lastFull = color;
}

export function Initialize() {
    running = false;
    saved = null;
    try {
        // The ANSI and Japanese variants use different key addresses on the same VID/PID.
        const fw = command(0xb0, [], 17);
        if (String.fromCharCode(fw[3], fw[4]) !== "69")
            throw new Error("Only GK70 ISO firmware is supported");
        const s = command(0x4b, [], 6);
        if (s[0] > 13 || s[4] > 10) throw new Error("Unexpected initial lighting mode");
        if (typeof device.setFrameRateTarget === "function") device.setFrameRateTarget(60);
        saved = s;
        running = true;
        started = 0;
        cursor = 0;
        scans = 0;
        writes = 0;
        activeMs = 0;
        lastFull = -1;
        last.fill(-1);
        device.log("GK70 ISO ready: " + ids.length + " keys, original mode " + saved[0], toFile);
    } catch (e) {
        device.log("GK70 initialization stopped: " + e, toFile);
    }
}

export function Render() {
    if (!running) return;
    try {
        const single = typeof gkMode !== "undefined" && gkMode === "Single color";
        if (!started || single !== whole) {
            whole = single;
            const c = rgb(8, 3);
            if (!started) command(0x4a, [0]);
            setAll(c);
            last.fill(-1);
            started = Date.now();
            scanStart = started;
        }
        if (whole) {
            const c = rgb(8, 3);
            if (c !== lastFull) setAll(c);
            return;
        }

        // Interleave keys across the board so the refresh boundary is not a visible strip.
        // 37 is coprime to 88, so each pass visits every key exactly once.
        const begin = Date.now();
        for (let n = 0; n < ids.length; n++) {
            const i = cursor;
            cursor = (cursor + 37) % ids.length;
            const packed = rgb(positions[i][0], positions[i][1]);
            if (packed !== last[i]) {
                sendKey(ids[i], packed);
                last[i] = packed;
                writes++;
            }
            if (cursor === 0) {
                scans++;
                if (scans === 1 || scans === 10 || scans === 60) {
                    const now = Date.now();
                    device.log(
                        "GK70: " +
                            scans +
                            " scans, " +
                            writes +
                            " acknowledgements in " +
                            (now - scanStart) +
                            " ms, HID " +
                            (activeMs + now - begin) +
                            " ms",
                        toFile
                    );
                }
            }
            // Bound time on the device thread and yield for the next canvas sample.
            if (Date.now() - begin >= 72) break;
        }
        activeMs += Date.now() - begin;
    } catch (e) {
        running = false;
        device.log("GK70 update stopped: " + e, toFile);
    }
}

export function Shutdown(suspending) {
    running = false;
    if (saved && started && !suspending) {
        try {
            command(0x4a, [saved[0]]);
            if (saved[0] < 10) command(0x4c, saved.slice(1));
        } catch (e) {
            device.log("GK70 restore: " + e, toFile);
        }
    }
    saved = null;
    started = 0;
}
