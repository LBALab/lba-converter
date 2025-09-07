// bricks.js
// Functions for decoding and encoding LBA1 bricks and converting to LBA2 format

/**
 * Decode LBA1 brick data (run-length encoded, palette-indexed)
 * @param {ArrayBuffer} buffer
 * @returns {Object} Decoded brick info
 */
export function decode_lba1_brick(buffer) {
    const data = new Uint8Array(buffer);
    const width = data[0];
    const height = data[1];
    const offset_x = data[2];
    const offset_y = data[3];
    const MAX_WIDTH = 48;
    const MAX_HEIGHT = 38;
    // Create a flat buffer for 48x38 pixels
    const flat_pixels = new Array(MAX_WIDTH * MAX_HEIGHT).fill(0);
    let ptr = 4;
    for (let y = 0; y < height; y++) {
        let x = 0;
        const numRuns = data[ptr++];
        for (let r = 0; r < numRuns; r++) {
            const spec = data[ptr++];
            const run_length = (spec & 0x3F) + 1;
            const color_flag = (spec & 0x40) !== 0;
            const copy_flag = (spec & 0x80) !== 0;
            if (color_flag) {
                const color = data[ptr++];
                for (let i = 0; i < run_length; i++) {
                    if (x < width && (y + offset_y) < MAX_HEIGHT && (x + offset_x) < MAX_WIDTH) {
                        flat_pixels[(y + offset_y) * MAX_WIDTH + (x + offset_x)] = color;
                    }
                    x++;
                }
            } else if (copy_flag) {
                for (let i = 0; i < run_length; i++) {
                    if (x < width && (y + offset_y) < MAX_HEIGHT && (x + offset_x) < MAX_WIDTH) {
                        flat_pixels[(y + offset_y) * MAX_WIDTH + (x + offset_x)] = data[ptr++];
                    } else {
                        ptr++;
                    }
                    x++;
                }
            } else {
                x += run_length;
            }
        }
    }
    // Convert flat buffer to 2D array
    let pixels_2d = [];
    for (let y = 0; y < MAX_HEIGHT; y++) {
        let row = [];
        for (let x = 0; x < MAX_WIDTH; x++) {
            row.push(flat_pixels[y * MAX_WIDTH + x]);
        }
        pixels_2d.push(row);
    }
    return { width: MAX_WIDTH, height: MAX_HEIGHT, offset_x: 0, offset_y: 0, pixels: pixels_2d };
}

/**
 * Encode brick data to LBA2 format (run-length encoded)
 * @param {Object} decoded
 * @returns {Uint8Array}
 */
export function encode_lba2_brick(decoded) {
    const MAX_WIDTH = 48;
    const MAX_HEIGHT = 38;
    // Use the original offsets and region from the decoded brick
    const width = decoded.original_width || MAX_WIDTH;
    const height = decoded.original_height || MAX_HEIGHT;
    const offset_x = decoded.original_offset_x || 0;
    const offset_y = decoded.original_offset_y || 0;
    const out = [MAX_WIDTH, MAX_HEIGHT, offset_x, offset_y];
    const pixels = decoded.pixels;
    for (let row = 0; row < MAX_HEIGHT; row++) {
        let row_pixels = new Array(MAX_WIDTH).fill(0);
        // Fill the region with brick data if within the region
        if (row >= offset_y && row < offset_y + height) {
            for (let col = 0; col < width; col++) {
                row_pixels[offset_x + col] = pixels[row][offset_x + col];
            }
        }
        // Now encode this row
        let runs = [];
        let col = 0;
        while (col < MAX_WIDTH) {
            // Skip run: consecutive zeros
            if (row_pixels[col] === 0) {
                let skip_len = 1;
                while (col + skip_len < MAX_WIDTH && row_pixels[col + skip_len] === 0 && skip_len < 0x40) {
                    skip_len++;
                }
                runs.push({ type: 'skip', length: skip_len });
                col += skip_len;
                continue;
            }
            // Color run: consecutive same non-zero color
            let color = row_pixels[col];
            let color_len = 1;
            while (
                col + color_len < MAX_WIDTH &&
                row_pixels[col + color_len] === color &&
                color !== 0 &&
                color_len < 0x40
            ) {
                color_len++;
            }
            if (color_len > 1) {
                runs.push({ type: 'color', length: color_len, color });
                col += color_len;
                continue;
            }
            // Copy run: sequence of non-zero, non-repeating colors
            let copy_start = col;
            let copy_len = 1;
            while (
                copy_start + copy_len < MAX_WIDTH &&
                row_pixels[copy_start + copy_len] !== 0 &&
                row_pixels[copy_start + copy_len] !== row_pixels[copy_start + copy_len - 1] &&
                copy_len < 0x40
            ) {
                copy_len++;
            }
            runs.push({ type: 'copy', length: copy_len, colors: row_pixels.slice(copy_start, copy_start + copy_len) });
            col += copy_len;
        }
        out.push(runs.length);
        for (const run of runs) {
            let spec = (run.length - 1) & 0x3F;
            if (run.type === 'color') spec |= 0x40;
            if (run.type === 'copy') spec |= 0x80;
            out.push(spec);
            if (run.type === 'color') {
                out.push(run.color);
            } else if (run.type === 'copy') {
                for (const c of run.colors) out.push(c);
            }
            // skip run has no extra data
        }
    }
    return Uint8Array.from(out);
}

/**
 * Convert LBA1 brick entry to LBA2 format
 * @param {Object} entry
 * @returns {Uint8Array}
 */
export function convert_brick(entry) {
    // const decoded = decode_lba1_brick(entry.content);
    // return encode_lba2_brick(decoded);

    return new Uint8Array(entry.content);
}
