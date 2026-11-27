// Remotion CLI defaults for this machine (macOS): WebGL through ANGLE, system Chrome.
import { Config } from "@remotion/cli/config";

Config.setChromiumOpenGlRenderer("angle");
Config.setBrowserExecutable(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
