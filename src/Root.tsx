// One <Composition> per short. Each short lives in its own folder: src/videos/<id>/.
import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";
import { BridgeShort as Heist001, BRIDGE_FRAMES as HEIST001_FRAMES } from "./videos/heist_001_chicken_tax_vans/Bridge";

export const Root: React.FC = () => (
  <>
    <Composition id="BridgeShort" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="heist-001-chicken-tax-vans" component={Heist001} durationInFrames={HEIST001_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
