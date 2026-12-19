# CHIP-8

Open index.html in a modern browser. The green CRT uses WebGPU when available and falls back to Canvas 2D. Sound starts on the first keypress or click. Mechanical key sounds distinguish presses from releases. CHIP-8 and SCHIP use a soft chord with a fading tail. XO-CHIP uses filtered pattern audio.

Use ↑ and ↓ to select, Enter to run, and Esc to return. The orange switch resets the console. The large legends on the keypad are CHIP-8 codes. The small legends show the physical keyboard mapping. The buttons also accept touch and mouse input.

| Game | Computer keys |
| --- | --- |
| MAZE3D | W / S move forward / backward, A / D turn left / right |
| Flight Runner | A and D steer |
| Br8kout | A and D move the paddle |
| Glitch Ghost | W A S D move, E converts humans |
| Mini Lights Out | Each of the 16 keys toggles the corresponding light and its neighbors |
| Snek | W A S D steer |
| Tank! | A and D adjust the first number, W and S adjust the second, F fires |
| Snake | W A S D start and steer |
| Octopeg | A and D aim, S drops a ball |
| GarlicScape | W A S D move |
| Flutter By | W flaps, S folds the wings |
| Skyward | 1 starts, W A S D move |

## Local games

Click the pixel arrow next to the navigation keys, choose a .ch8 or .sc8 file, review the name, interpreter and speed, then select **Add to list**. Press Enter to run the selected game. The amber indicator follows the highlighted or running program. Press ↑ at the top of the list to jump to the last game.

The file stays on your computer. Imports and saved flag registers use browser local storage. Use the same browser profile and address to access them again. Clearing site data, private browsing or moving the HTML file can remove access to the saved copies. Keep your original ROMs.

The picker suggests SCHIP for .sc8 and CHIP-8 for .ch8. Files larger than 3,584 bytes require XO-CHIP. For smaller extension games, choose the appropriate mode before saving. The speed is an instruction budget per 60 Hz tick.

## Programs

MAZE3D is an original CHIP-8 game. Explore the corridors and step through the gap where the floor grid stretches to the horizon. Tap any keypad key to skip the intro. The clock shows elapsed minutes and seconds for the current maze, capped at 99:59. An escape earns 100 points plus one for each second remaining in the first minute. The trophy shows the cumulative score, capped at 24,999. A soft tone signals a fresh maze. Returning to the library or powering off ends the scoring session. Each turn is 90 degrees. Tap for a single step or hold to repeat. On the virtual keypad, use 5 and 8 to move, 7 and 9 to turn.

Run `node maze3d.cjs` to rebuild programs/MAZE3D.ch8, then `node pack.cjs` to update the offline package. The ROM implements randomized depth-first carving, collision checks and 64 grid traversal rays. It uses precomputed projection tables, writable code for sprite clipping, and a fast interpreter with 20,000 instructions per 60 Hz tick. It targets the included emulator.

The other eleven ROMs come from the [CHIP-8 Archive](https://johnearnest.github.io/chip8Archive/) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The original authors and recommended instruction counts are listed in programs/index.json. [Source binaries](https://github.com/JohnEarnest/chip8Archive/tree/master/roms).

To bundle another game, put its binary in programs/ and add title, file, mode and ticks to programs/index.json. Mode can be CHIP-8 (default), SCHIP or XO-CHIP. Use up to 18 characters for the title. Maximum sizes are 3,584 bytes for CHIP-8 and SCHIP and 65,024 for XO-CHIP.

The modern SCHIP profile supports resolution switching, scrolling, 16×16 sprites, large font, flags and program exit. It defaults to clipping, VX shifts, BXNN jumps and keeping I after register transfers. The manifest can override these with clip, shiftX, jumpX and keepI booleans for Octo-authored games. This profile does not emulate historical HP calculator timing or half-pixel scrolling.

[XO-CHIP](https://johnearnest.github.io/Octo/docs/XO-ChipSpecification.html) adds 64 KiB memory, long addresses, range transfers, 16 flags, two graphics planes, upward scrolling, pattern audio and pitch. The CRT maps the four pixel values to four green intensity levels including black.

When served over localhost or HTTPS the console reads the JSON and ROMs directly. For example, run `python -m http.server 8080 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8080/. For direct file opening, regenerate offline.js with `node pack.cjs` after changing programs. No build step is needed for the included games.

Run `node test.cjs` for CPU checks and a simulated minute of input for each ROM.
Run `node maze-test.cjs` to solve 40 generated mazes through keypad inputs and verify automatic restarts.

