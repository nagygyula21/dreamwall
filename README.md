# <img src="docs/icon.png" width="48" height="48" alt=""> Dreamwall

A GNOME Shell extension that generates wallpapers from a text prompt with AI.

![Top bar menu](docs/screenshot-menu.png)

## Features

- Generate a new wallpaper from the top bar menu
- Build prompts from a subject, style, mood and colors, plus your own details
- Save several prompts, reorder them, and choose one or a random one when generating
- Generate new wallpapers automatically at a set interval, in order or at random
- Choose the aspect ratio and resolution, or follow the screen
- Choose how the image fits the screen (zoom, scaled, stretched…)
- Preview the current wallpaper and switch back to earlier ones from the top bar menu
- Keeps only the last generated images, in a folder of your choice

![General settings](docs/screenshot-general.png)
![Prompt settings](docs/screenshot-prompts.png)

## Backends

### Cloudflare Workers AI

Free daily allowance, no credit card needed.

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Copy your **Account ID**.
3. Create an API token from the **Workers AI** template.

The default model, `@cf/black-forest-labs/flux-1-schnell`, is the cheapest one, but it always generates square images.

### OpenAI-compatible

Any service with an OpenAI-compatible `/images/generations` endpoint:

| Service | API address | Model |
|---|---|---|
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash-image` |
| OpenAI | `https://api.openai.com/v1` | `gpt-image-1` |
| Pollinations | `https://gen.pollinations.ai/v1` | `black-forest-labs/flux.1-schnell` |
| Open WebUI | `https://your-server/api/v1` | optional |

Some services accept only a few fixed image sizes.

### ComfyUI

1. Build a text-to-image workflow and export it with **Export (API)**.
2. Replace the values in the JSON file with these placeholders:
   - `"%prompt%"` in the positive prompt text
   - `"%width%"` and `"%height%"` in the latent image size
   - `"%seed%"` in the sampler seed
3. Choose the file in the settings.

See [docs/comfyui-workflow.json](docs/comfyui-workflow.json) for an example.

## API keys

API keys and tokens are stored in the GNOME keyring, not in GSettings.

## Installation from source

```sh
git clone https://github.com/nagygyula21/dreamwall.git
cd dreamwall
./scripts/pack.sh
gnome-extensions install --force dist/dreamwall@nagygyula21.shell-extension.zip
```

Log out and back in, then enable the extension:

```sh
gnome-extensions enable dreamwall@nagygyula21
```

## Development

Run a nested GNOME Shell (needs the `mutter-dev-bin` package on Ubuntu):

```sh
./scripts/run-nested.sh
```

Watch the log:

```sh
journalctl -f -o cat /usr/bin/gnome-shell
```

## License

GPL-2.0-or-later. See [LICENSE](LICENSE).
