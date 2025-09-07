#! /usr/bin/env node

import fs from "node:fs/promises";
import path from 'node:path';
import HQRLib from "@lbalab/hqr";

const { HQR, HQREntry, CompressionType } = HQRLib;

const decode_lba1_grid = (buffer) => {
    // copy the header 32 bytes from the end of the buffer
    const data = new Uint8Array(buffer);
    const header = data.slice(data.byteLength - 32); 
    return { data, header }
}

const encode_lba2_grid = (data, header, library_index = 0, fragment_index = 0) => {
    // LBA2 grid: 34-byte header, then offset block, then column data
    // Header block:
    // 0x00: BYTE library index
    // 0x01: BYTE fragment index
    // 0x02-0x21: 32 bytes layout usage
    const out = new Uint8Array(34 + data.byteLength);
    out[0] = library_index;
    out[1] = fragment_index;
    if (header) {
        out.set(header, 2);
    }
    out.set(data, 34);
    return out;
}

const convert_grid = (entry, library_index = 0, fragment_index = 0) => {
    const { data, header } = decode_lba1_grid(entry.content);
    return encode_lba2_grid(data, header, library_index, fragment_index);
}

// https://lbafileinfo.kaziq.net/index.php/LBA2:BKG_information_file
const convert_lba_bkg = async (input_path, output_dir) => {
    // Read LBA1 HQR files
    let file = await fs.readFile(path.join(input_path, 'LBA_GRI.HQR'));
    const lba_grid_hqr = HQR.fromArrayBuffer(
        file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
    file = await fs.readFile(path.join(input_path, 'LBA_BRK.HQR'));
    const lba_brk_hqr = HQR.fromArrayBuffer(
        file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
    file = await fs.readFile(path.join(input_path, 'LBA_BLL.HQR'));
    const lba_bll_hqr = HQR.fromArrayBuffer(
        file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );

    const grids = lba_grid_hqr.entries
        .map((entry, i) => convert_grid(entry, i));

    const fragments = []; // TODO

    // const { uniqueLibraries, indexMap: libraryIndexMap } = deduplicate_libraries(lba_bll_hqr.entries);
    // const libraries = uniqueLibraries.map(entry => convert_library(entry));

    const libraries = lba_bll_hqr.entries
        .map(entry => entry.content);

    const bricks = lba_brk_hqr.entries
        .map(entry => entry.content);

    const header = new Uint8Array(0x1C);
    const header_view = new DataView(header.buffer);
    // first grid index
    header_view.setUint16(0x00, 1, true);
    // first grid fragment index
    header_view.setUint16(0x02, grids.length + 1, true);
    // first library index
    header_view.setUint16(0x04, grids.length + fragments.length + 1, true);
    // first brick index
    header_view.setUint16(0x06, grids.length + fragments.length + libraries.length + 1, true);
    // number of bricks
    header_view.setUint16(0x08, bricks.length + 1, true);
    // transparent brick index
    header_view.setUint16(0x0A, 126, true);
    // largest grid size - 2
    header_view.setUint32(0x0C, grids.length > 0 ? grids[0].length - 2 : 0, true);
    // largest library size
    header_view.setUint32(0x10, libraries.length > 0 ? libraries[0].length : 0, true);
    // unknown
    header_view.setUint32(0x14, 387434, true);
    header_view.setUint32(0x18, 86875, true);

    // Build LBA2 BKG HQR
    const lba2_bkg_hqr = new HQR();
    lba2_bkg_hqr.entries.push(new HQREntry(header, CompressionType.NONE));

    grids.forEach((data, i) => {
        // // If grid has a library index, update it
        // if (data && data.length >= 1) {
        //     const oldLibIdx = data[0];
        //     const newLibIdx = libraryIndexMap[oldLibIdx] ?? 0;
        //     data[0] = newLibIdx;
        // }
        lba2_bkg_hqr.entries.push(new HQREntry(data, CompressionType.NONE));
    });
    fragments.forEach((data, i) => lba2_bkg_hqr.entries.push(new HQREntry(data, CompressionType.NONE)));
    libraries.forEach((data, i) => lba2_bkg_hqr.entries.push(new HQREntry(data, CompressionType.NONE)));
    bricks.forEach((data, i) => lba2_bkg_hqr.entries.push(new HQREntry(data, CompressionType.NONE)));

    console.log('HQR entries length:', lba2_bkg_hqr.entries.length);

    const output_path = path.join(output_dir, 'LBA_BKG.HQR');
    await fs.writeFile(output_path, Buffer.from(lba2_bkg_hqr.toArrayBuffer()));
    console.log(`Converted LBA_BKG.HQR written to ${output_path}`);
}

const main = async (argv) => {
    const args = argv.slice(1)
    if (args.length < 2) {
        console.error("Usage: lba-converter <input-path>")
        process.exit(1)
    }

    const input_path = args[1]

    const input_dir = path.dirname(input_path)
    const output_dir = "./dist"
    await fs.mkdir(output_dir, { recursive: true })

    convert_lba_bkg(input_path, output_dir)
}

await main(process.argv)
