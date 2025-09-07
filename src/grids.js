// grids.js
// Functions for decoding and encoding LBA1 grids and converting to LBA2 format

/**
 * Decode LBA1 grid entry
 * @param {ArrayBuffer} buffer
 * @returns {Object} Decoded grid info
 */
export function decode_lba1_grid(buffer) {
    const data = new Uint8Array(buffer);
    // LBA1 grid: 64x64 columns, each with up to 25 blocks
    // Header: 4096 offsets (2 bytes each)
    const NUM_OFFSETS = 64 * 64;
    const offsets = [];
    for (let i = 0; i < NUM_OFFSETS; i++) {
        offsets.push(data[i * 2] | (data[i * 2 + 1] << 8));
    }
    // Column data starts after header (8192 bytes)
    const columns = [];
    let col_ptr = 8192;
    for (let i = 0; i < NUM_OFFSETS; i++) {
        const offset = offsets[i];
        // Each column is run-length encoded, decode as needed
        // For now, just store offset for each column
        columns.push({ offset });
    }
    // At the end: 32 bytes for layout usage (not handled here)
    return { offsets, columns };
}

/**
 * Encode grid entry to LBA2 format
 * @param {Object} decoded
 * @param {number} library_index
 * @param {number} fragment_index
 * @param {Uint8Array} layout_usage
 * @returns {Uint8Array}
 */
export function encode_lba2_grid(data, library_index = 0, fragment_index = 0, layout_usage = null) {
    // LBA2 grid: 34-byte header, then offset block, then column data
    // Header block:
    // 0x00: BYTE library index
    // 0x01: BYTE fragment index
    // 0x02-0x21: 32 bytes layout usage
    const header = new Uint8Array(34);
    header[0] = library_index;
    header[1] = fragment_index;
    if (layout_usage) {
        header.set(layout_usage, 2);
    }
    // Offset block and column data
    // For now, just reconstruct the original grid data after the header
    const grid_data = data || new Uint8Array(0);
    const out = new Uint8Array(header.length + grid_data.byteLength);
    out.set(header, 0);
    out.set(grid_data, header.length);
    return out;
}

/**
 * Convert LBA1 grid entry to LBA2 format
 * @param {Object} entry
 * @param {number} library_index
 * @param {number} fragment_index
 * @param {Uint8Array} layout_usage
 * @returns {Uint8Array}
 */
export function convert_grid(entry, library_index = 0, fragment_index = 0, layout_usage = null) {
    return encode_lba2_grid(entry.content, library_index, fragment_index, layout_usage);
}
