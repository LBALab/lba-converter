// libraries.js
// Functions for decoding and encoding LBA1 block libraries and converting to LBA2 format
/**
 * Deduplicate libraries and build index mapping
 * @param {Array<Uint8Array>} libraryEntries
 * @returns {{uniqueLibraries: Array<Uint8Array>, indexMap: Array<number>}}
 */
export function deduplicate_libraries(libraryEntries) {
    const uniqueLibraries = [];
    const indexMap = [];
    const seen = new Map();
    for (let i = 0; i < libraryEntries.length; i++) {
        const entry = libraryEntries[i];
        const key = Buffer.from(entry.content).toString('base64');
        if (seen.has(key)) {
            indexMap[i] = seen.get(key);
        } else {
            uniqueLibraries.push(entry);
            indexMap[i] = uniqueLibraries.length - 1;
            seen.set(key, indexMap[i]);
        }
    }
    return { uniqueLibraries, indexMap };
}

/**
 * Decode LBA1 block library entry
 * @param {ArrayBuffer} buffer
 * @returns {Object} Decoded block info
 */
export function decode_lba1_library(buffer) {
    const data = new Uint8Array(buffer);
    // Determine number of layouts from pointer table (ends when offset is 0 or out of bounds)
    let num_layouts = 0;
    for (let i = 0; i < 512; i += 2) {
        const offset = data[i] | (data[i + 1] << 8);
        if (offset === 0) break;
        num_layouts++;
    }
    const pointers = [];
    for (let i = 0; i < num_layouts; i++) {
        pointers.push((data[i * 2] | (data[i * 2 + 1] << 8)));
    }
    // Each layout entry
    const layouts = [];
    for (let i = 0; i < num_layouts; i++) {
        const offset = pointers[i];
        if (offset === 0) continue; // unused layout
        // Dimensions: 3 bytes (x, y, z)
        const dim_x = data[offset];
        const dim_y = data[offset + 1];
        const dim_z = data[offset + 2];
        // Index data: 4 bytes per brick (x * y * z)
        const num_bricks = dim_x * dim_y * dim_z;
        const bricks = [];
        let brick_ptr = offset + 3;
        for (let b = 0; b < num_bricks; b++) {
            const shape = data[brick_ptr];
            const type = data[brick_ptr + 1];
            const brick = data[brick_ptr + 2] | (data[brick_ptr + 3] << 8);
            const sound = type & 0x0F;
            const sound2 = (type >> 4) & 0x0F;
            const groundType = (type & 0xFF) === 0xF1 ? 1 : 0;
            bricks.push({ shape, sound, sound2, groundType, brick });
            brick_ptr += 4;
        }
        layouts.push({ dim_x, dim_y, dim_z, bricks });
    }
    return { pointers, layouts };
}

/**
 * Encode block library entry to LBA2 format
 * @param {Object} decoded
 * @returns {Uint8Array}
 */
export function encode_lba2_library(decoded) {
    // Reconstruct the binary format
    const { pointers, layouts } = decoded;
    const out = new Uint8Array(512 + layouts.reduce((sum, l) => sum + 3 + l.bricks.length * 4, 0));
    // Write pointers
    for (let i = 0; i < 256; i++) {
        const ptr = pointers[i] || 0;
        out[i * 2] = ptr & 0xFF;
        out[i * 2 + 1] = (ptr >> 8) & 0xFF;
    }
    // Write layouts
    let pos = 512;
    for (const layout of layouts) {
        out[pos++] = layout.dim_x;
        out[pos++] = layout.dim_y;
        out[pos++] = layout.dim_z;
        for (const brick of layout.bricks) {
            out[pos++] = brick.shape;
            // For LBA2, upper nibble is groundType, lower nibble is sound
            out[pos++] = (brick.sound & 0x0F) | ((brick.groundType & 0x0F) << 4);
            out[pos++] = brick.brick & 0xFF;
            out[pos++] = (brick.brick >> 8) & 0xFF;
        }
    }
    return out;
}

/**
 * Convert LBA1 block library entry to LBA2 format
 * @param {Object} entry
 * @returns {Uint8Array}
 */
export function convert_library(entry) {
    const decoded = decode_lba1_library(entry.content);
    return encode_lba2_library(decoded);
}
