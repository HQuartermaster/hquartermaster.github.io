# Airframe / Hangar 01

Open Hangar.html directly in a modern WebGL 2 browser. The page embeds the library, model, JSON and downloads. No server is required for the built file. Use the download menu for the animated GLB or the source Blender rig. The comic look, lights and exhaust glow belong to the viewer.

Drag to orbit, pinch or scroll to zoom. Use the camera buttons to reset the view. Hold W or S to set the exhaust level. Hold A or D for rudder, Up or Down for canards and all four trailing-edge elevons together, Left or Right for differential elevons. Pitch and roll combine through nested pivots. The fin stays fixed. Release to center. Press G once to toggle the gear. The on-screen keys support touch. These are display animations. The body stays fixed, including with the gear up.

## Change aircraft

1. Put a self-contained, uncompressed GLB beside aircraft.json. Use Y up, nose along +X and model-space coordinates. A single fused mesh needs separate movable parts before it can articulate.
2. Edit aircraft.json. Set model, name, type and subtitle. Set blend to a matching optional download or remove it. Use relative file names. Set center to the orbit focus [x,y,z], span to the model's longest dimension in its own units and floor to the wheel contact Y. contacts is an optional array of [x,z,width,depth] contact shadows. Each optional exhaust uses a model-space position, outward direction and radius. Multiple exhausts are supported.
3. Choose clips or bindings for each moving part. The viewer can mix the two on different nodes. Remove unused clip mappings and set unused arrays to []. A static GLB can use an empty clips object and empty bindings.
4. Run npm install and npm run build from this folder using Node.js 22 or newer. Reopen Hangar.html after each change. index.html is the editable template. pack.cjs bundles the JavaScript and embeds the assets for direct offline use.

## Part convention

For embedded glTF animations, clips maps the semantic control to a clip name. Give each clip distinct node tracks. Gear and thrust run from 0 to 1. For gear, 0 means extended. For thrust, 0 means idle. Rudder, roll and pitch use the middle of each clip as neutral. Their first frames correspond to D, Right and Down and their last frames to A, Left and Up. The optional slats clip follows the magnitude of the roll input. This example GLB also stores a part label in each animated node's extras.

For pivoted objects without clips, give each glTF node a unique name or extras.part value. Place the node origin at its hinge. Use one binding per node in aircraft.json. The local rotation is relative to the rest quaternion. The translation offset uses parent space. Use nested nodes for combined actions.

```json
{
  "clips": {},
  "bindings": [
    {"part":"TailPanel","control":"rudder","axis":[0,1,0],"degrees":20},
    {"part":"LeftPanel","control":"roll","axis":[0,0,1],"degrees":18},
    {"part":"RightPanel","control":"roll","axis":[0,0,1],"degrees":-18},
    {"part":"GearGroup","control":"gear","axis":[1,0,0],"degrees":85,"offset":[0,0.1,0]}
  ]
}
```

Supported binding controls are rudder, pitch, roll (range -1 to +1), gear and thrust (range 0 to 1). In scene.json each keyboard list contains a label followed by positive and negative KeyboardEvent.code values, or one toggle code for gear. Camera positions are in normalized scene units.

## Files

- main.js handles the model, input, camera and downloads.
- hangar.js builds the environment separately. scene.json holds the bay dimensions, views and key mapping.
- ink.js contains the diffuse cel shader, depth outlines, halftone and bloom passes.
- index.html contains the HTML and CSS. The built file regenerates from this template.
- The included Three.js license covers the bundled runtime.


