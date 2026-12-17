import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { wipe } from "@remotion/transitions/wipe";
import { slide } from "@remotion/transitions/slide";
import { fade } from "@remotion/transitions/fade";
import { Fragment } from "react";
import { IntroScene } from "./scenes/IntroScene";
import { DealScene } from "./scenes/DealScene";
import { OutroScene } from "./scenes/OutroScene";
import { deals, accroche } from "./data";
import { StyleProvider } from "./lib/style-context";
import { DEFAULT_STYLE_ID, getStyle, type StyleId } from "./lib/styles";
import { LayoutQA, type QACheckpoint } from "./lib/LayoutQA";

interface MainVideoProps {
  styleId?: StyleId;
}

const pickTransition = (kind: "wipe" | "fade" | "slide", i: number) => {
  switch (kind) {
    case "fade":  return fade({ shouldFadeOutExitingScene: true });
    case "slide": return slide({ direction: i % 2 === 0 ? "from-right" : "from-left" });
    case "wipe":
    default:      return i % 2 === 0 ? wipe({ direction: "from-left" }) : wipe({ direction: "from-bottom" });
  }
};

const TOTAL = deals.length;

// Durées par scène (inchangées) — le total est ajusté par durationInFrames
// dans Root.tsx en fonction de transitionFrames de chaque style.
// Intro « accroche » : 2 s au lieu de 2,7 s (le produit est déjà à l'écran dès la 1re image).
// Garder en phase avec INTRO_ACCROCHE (scripts/lib/audio-mix.mjs).
const INTRO_FRAMES = accroche ? 60 : 80;
const DEAL_FRAMES  = 130;
// Pépite du jour (un seul produit) : fin plus courte, la vidéo reste dynamique (~6,5 s).
// Garder en phase avec scripts/lib/audio-mix.mjs (OUTRO).
const OUTRO_FRAMES = deals.length === 1 ? 70 : 110;

export const MainVideo: React.FC<MainVideoProps> = ({ styleId }) => {
  const s = getStyle(styleId);
  const timing = linearTiming({
    durationInFrames: s.motion.transitionFrames,
    easing: s.motion.easing,
  });

  // Instants « posés » de chaque scène pour le contrôle de mise en page :
  // une fois les entrées animées terminées, avant la transition de sortie.
  const T = s.motion.transitionFrames;
  const dealStart = (i: number) => INTRO_FRAMES - T + i * (DEAL_FRAMES - T);
  const checkpoints: QACheckpoint[] = [
    { frame: INTRO_FRAMES - T - 5, scene: "intro" },
    ...deals.map((_, i) => ({ frame: dealStart(i) + DEAL_FRAMES - T - 8, scene: `offre-${i + 1}` })),
    { frame: dealStart(TOTAL) + OUTRO_FRAMES - 10, scene: "fin" },
  ];
  const fonts = Array.from(new Set([s.fonts.display, s.fonts.kinetic, s.fonts.body]));

  return (
    <StyleProvider styleId={styleId ?? DEFAULT_STYLE_ID}>
      <LayoutQA checkpoints={checkpoints} fonts={fonts} />
      <AbsoluteFill style={{ backgroundColor: s.paper }}>
        <TransitionSeries>
          <TransitionSeries.Sequence durationInFrames={INTRO_FRAMES}>
            <IntroScene />
          </TransitionSeries.Sequence>
          <TransitionSeries.Transition presentation={pickTransition(s.motion.transitionKind, 0)} timing={timing} />

          {deals.map((deal, i) => (
            <Fragment key={i}>
              <TransitionSeries.Sequence durationInFrames={DEAL_FRAMES}>
                <DealScene deal={deal} index={i} total={TOTAL} />
              </TransitionSeries.Sequence>
              <TransitionSeries.Transition
                presentation={pickTransition(s.motion.transitionKind, i + 1)}
                timing={timing}
              />
            </Fragment>
          ))}

          <TransitionSeries.Sequence durationInFrames={OUTRO_FRAMES}>
            <OutroScene />
          </TransitionSeries.Sequence>
        </TransitionSeries>
      </AbsoluteFill>
    </StyleProvider>
  );
};

export const SCENE_DURATIONS = {
  intro: INTRO_FRAMES,
  deal: DEAL_FRAMES,
  outro: OUTRO_FRAMES,
};

/**
 * Total frames pour un style donné.
 * Formule : intro + N*deal + outro - (N+1)*transitionFrames
 */
export const computeTotalFrames = (styleId: StyleId): number => {
  const s = getStyle(styleId);
  const transitions = TOTAL + 1;
  return INTRO_FRAMES + TOTAL * DEAL_FRAMES + OUTRO_FRAMES - transitions * s.motion.transitionFrames;
};
