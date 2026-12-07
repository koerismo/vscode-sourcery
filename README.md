# Sourcery

An extension for thorough Source Engine format integration.

### [READ KNOWN ISSUES BEFORE USING THIS EXTENSION](#known-issues)

## Features

### Formats
- Details: Custom editor and 3d preview
- KeyValues: Syntax highlighting, schema validation and completion
- MDLs: Compilation, \*skin editing, \*automatic name patching, \*3d preview
- QCs: \*Syntax highlighting, \*context-aware autocompletions
- VMTs: Syntax highlighting, context-aware autocompletions and annotations, material browsing
- VTFs: Previewing and \*editing
- VPKs: Filesystem integration

*\* Unfinished*

### Game Mounting
If a gameinfo.txt can be found in the workspace root, or a custom one has been defined in the settings, Sourcery will mount the active game's filesystem, allowing Sourcery's features to reference all assets accessible by the game. This also enables the `mod://` uri, which reads from the mod's filesystem.

### Model Utilities
- Models will automatically update their names when renamed or moved.
- Assets can be copied from any mounted folder into the current workspace with the `Copy To Mod` command.
- When a game is mounted, models can be compiled asynchronously when a QC is opened - without configuring studiomdl manually.
- Material utilities
	- VMT editing:
		- Autocompletes shader types
		- Autocompletes and validates properties, accounting for shader types.
		- Autocompletes material proxy properties
		- When a game is mounted, links will appear on all textures in the currently-open vmt.
	- Game materials can be quickly browsed with the multithreaded material/texture browser.
	- Textures can be retargeted (changing their version) with a right-click action in the file tree.
- Detail utilities
	- When a game is mounted, detail props can be configured through the visual editor.
	- Detail files in the current workspace are autocompleted and linked in vmts.

## Known Issues

- The detail editor occasionally has issues with the mouse "sticking" in the UV editor. Clicking again should resolve it.
- The detail editor does not load game models.
- The material preview has been disabled for the time being due to in-game innacuracy.
- On Windows, the model name updater may use incorrectly-formatted paths. 
- The model skin editor is nonfunctional at this time.

## Attributions

Some parsing code has been adapted from other projects under their appropriate licenses. Wherever this is the case, a comment linking back to the original code will be present.

