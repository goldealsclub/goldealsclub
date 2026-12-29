import { Composition } from "remotion";
import { MainVideo, computeTotalFrames, SCENE_DURATIONS } from "./MainVideo";
import { IntroScene } from "./scenes/IntroScene";
import { DealScene } from "./scenes/DealScene";
import { OutroScene } from "./scenes/OutroScene";
import { Cover, type CoverProps } from "./Cover";
import { StoryAnnonce } from "./StoryAnnonce";
import { Carrousel, type CarrouselProps } from "./Carrousel";
import { Pepite, PEPITE_FRAMES } from "./Pepite";
import { ConceptSoldes, conceptFrames, type ConceptSoldesProps } from "./ConceptSoldes";
import { SoldesVoix, soldesVoixFrames, type SoldesVoixProps } from "./SoldesVoix";
import { CampagneElement, SoldesVintage, soldesVintageFrames, type SoldesVintageProps } from "./SoldesVintage";
import { StorySoldes, type StoryProps } from "./SoldesStory";
import { EpisodePresentation, P1_FRAMES, type EpisodePresentationProps } from "./SoldesEpisodePresentation";
import { Episode1, Episode2, DernierPlanE1, E1_FRAMES, E2_FRAMES, dureeE2, type Episode1Props, type Episode2Props } from "./SoldesEpisodes";
import { ApercuPresentation, type ApercuProps } from "./SoldesPresentation";
import { deals } from "./data";
import { StyleProvider } from "./lib/style-context";
import { STYLES, type StyleId } from "./lib/styles";

const STYLE_IDS: StyleId[] = ["adidas", "zara", "nike"];
const QA_STRESS_DEAL = {
  ...deals[0],
  title: "Chaussures de football enfant adidas F50 Club FG/AG édition spéciale",
  brand: "New Balance Athletics",
  salePrice: 1299.99,
  originalPrice: 1599.99,
};

// Wrappers QA solo : injectent le StyleProvider pour les scènes isolées
const wrapWithStyle = <P extends object>(
  Component: React.FC<P>,
  styleId: StyleId,
): React.FC<P> => (props) => (
  <StyleProvider styleId={styleId}>
    <Component {...props} />
  </StyleProvider>
);

export const RemotionRoot = () => (
  <>
    {/* ── Composition principale (rétro-compat, default = adidas) ── */}
    <Composition
      id="main"
      component={MainVideo}
      durationInFrames={computeTotalFrames("adidas")}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ styleId: "adidas" as StyleId }}
    />

    {/* ── Une compo par direction artistique ── */}
    {STYLE_IDS.map((id) => (
      <Composition
        key={id}
        id={`main-${id}`}
        component={MainVideo}
        durationInFrames={computeTotalFrames(id)}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ styleId: id }}
      />
    ))}

    {/* ── QA solo : 3 scènes × 3 styles = 9 compositions ─────────── */}
    {STYLE_IDS.map((id) => (
      <Composition
        key={`qa-intro-${id}`}
        id={`qa-intro-${id}`}
        component={wrapWithStyle(IntroScene, id)}
        durationInFrames={SCENE_DURATIONS.intro}
        fps={30}
        width={1080}
        height={1920}
      />
    ))}
    {STYLE_IDS.map((id) => (
      <Composition
        key={`qa-deal-${id}`}
        id={`qa-deal-${id}`}
        component={wrapWithStyle(DealScene, id)}
        durationInFrames={SCENE_DURATIONS.deal}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          deal: QA_STRESS_DEAL,
          index: 0,
          total: deals.length || 5,
        }}
      />
    ))}
    {STYLE_IDS.map((id) => (
      <Composition
        key={`qa-outro-${id}`}
        id={`qa-outro-${id}`}
        component={wrapWithStyle(OutroScene, id)}
        durationInFrames={SCENE_DURATIONS.outro}
        fps={30}
        width={1080}
        height={1920}
      />
    ))}

    {/* ── Alias QA legacy (utilisent le style par défaut) ────────── */}
    <Composition
      id="qa-intro"
      component={wrapWithStyle(IntroScene, "adidas")}
      durationInFrames={SCENE_DURATIONS.intro}
      fps={30} width={1080} height={1920}
    />
    <Composition
      id="qa-deal"
      component={wrapWithStyle(DealScene, "adidas")}
      durationInFrames={SCENE_DURATIONS.deal}
      fps={30} width={1080} height={1920}
      defaultProps={{ deal: QA_STRESS_DEAL, index: 0, total: deals.length || 5 }}
    />
    <Composition
      id="qa-outro"
      component={wrapWithStyle(OutroScene, "adidas")}
      durationInFrames={SCENE_DURATIONS.outro}
      fps={30} width={1080} height={1920}
    />

    {/* ── Vidéo « concept » des soldes : une offre par boutique partenaire ── */}
    <Composition
      id="concept-soldes"
      component={ConceptSoldes}
      durationInFrames={conceptFrames()}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ mode: "avant", deals: [], logos: [], nbBoutiques: 27, nbOffres: 17000 } as ConceptSoldesProps}
      calculateMetadata={({ props }) => ({ durationInFrames: conceptFrames((props as ConceptSoldesProps).deals.length || 5) })}
    />

    {/* ── Soldes avec voix off (scripts/generate-concept.mjs) ───── */}
    <Composition
      id="soldes-voix"
      component={SoldesVoix}
      durationInFrames={600}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ mode: "pendant", deals: [], hero: 0, montage: [], nbBoutiques: 27, nbOffres: 17000, scenes: [] } as SoldesVoixProps}
      calculateMetadata={({ props }) => ({ durationInFrames: soldesVoixFrames((props as SoldesVoixProps).scenes) })}
    />

    {/* ── Soldes « American vintage » (direction validée le 27/12/2026) ─ */}
    <Composition id="campagne-element" component={CampagneElement} durationInFrames={1} fps={30} width={1120} height={2048} defaultProps={{ element: "mannequin" as const }} />
      <Composition
      id="soldes-vintage"
      component={SoldesVintage}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ mode: "avant", deals: [], hero: 0, montage: [], nbBoutiques: 27, nbOffres: 17000, scenes: [] } as SoldesVintageProps}
      calculateMetadata={({ props }) => ({ durationInFrames: soldesVintageFrames((props as SoldesVintageProps).scenes) })}
    />

    {/* ── Soldes en deux épisodes (brief du 27/12, 19 h 48) ───────── */}
    <Composition id="soldes-story" component={StorySoldes as unknown as React.FC<Record<string, unknown>>} durationInFrames={1} fps={30} width={1080} height={1920}
      defaultProps={{ jour: 5, texte: "Les soldes", accent: "arrivent !", apercu: false } as unknown as Record<string, unknown>} />
    <Composition id="soldes-episode-1-presentation" component={EpisodePresentation as unknown as React.FC<Record<string, unknown>>} durationInFrames={P1_FRAMES} fps={30} width={1080} height={1920}
      defaultProps={{ datePublication: "2027-01-01", nbBoutiques: 30, offre: { capture: "concept/capture-offre-puma.png", marchand: { nom: "Puma", src: "partenaires/partner-puma.svg", ratio: 48 / 37 }, produit: "PUMA Caven 2.0", prix: "34 €" }, produits: [], articles: [], marques: [] } as unknown as Record<string, unknown>} />
    <Composition id="soldes-episode-1" component={Episode1} durationInFrames={E1_FRAMES} fps={30} width={1080} height={1920}
      defaultProps={{ joursAvant: 5, produits: [], nbOffres: 16650, nbBoutiques: 27 } as Episode1Props} />
    <Composition id="soldes-episode-2" component={Episode2} durationInFrames={E2_FRAMES} fps={30} width={1080} height={1920}
      defaultProps={{ accroche: undefined as unknown as Episode2Props["accroche"], deals: [], montage: [], nbOffres: 16650, nbBoutiques: 27, remiseMax: 69 } as Episode2Props}
      calculateMetadata={({ props }) => ({ durationInFrames: dureeE2((props as Episode2Props).timing) })} />
    <Composition id="soldes-raccord" component={DernierPlanE1} durationInFrames={1} fps={30} width={1080} height={1920} />
    {/* Épisode 1, version présentation : aperçus scène par scène (avant validation) */}
    <Composition id="soldes-presentation-apercu" component={ApercuPresentation as unknown as React.FC<Record<string, unknown>>} durationInFrames={240} fps={30} width={1080} height={1920}
      defaultProps={{ scene: "galerie-a", nbBoutiques: 27, offre: { capture: "concept/capture-offre-puma.png", marchand: { nom: "Puma", src: "partenaires/partner-puma.svg", ratio: 48 / 37 }, produit: "PUMA Caven 2.0", prix: "34 €" },
        produits: [], articles: [], marques: [] } satisfies ApercuProps} />

    {/* ── Couverture des vidéos (image fixe) ─────────────────────── */}
    <Composition
      id="cover"
      component={Cover}
      durationInFrames={1}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ heroIndex: 0 } as CoverProps}
    />

    {/* ── Story « Nouveau réel » (image fixe, publiée après chaque réel) ── */}
    <Composition
      id="story-annonce"
      component={StoryAnnonce}
      durationInFrames={1}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ themeLabel: "Sneakers", heroIndex: 0 } as CoverProps}
    />

    {/* Pépite du jour : un seul produit, identité noir et or, calée sur pepite-beat.mp3 (128 BPM). */}
    <Composition id="pepite" component={Pepite} durationInFrames={PEPITE_FRAMES} fps={30} width={1080} height={1920} />

    {/* Carrousel photo 4:5 (une image par article) : aperçu, pas encore publié. */}
    <Composition
      id="carrousel"
      component={Carrousel}
      durationInFrames={1}
      fps={30}
      width={1080}
      height={1350}
      defaultProps={{ index: 0, lien: "goldealsclub.com/video/sneakers" } as CarrouselProps}
    />
    <Composition
      id="carrousel-carre"
      component={Carrousel}
      durationInFrames={1}
      fps={30}
      width={1080}
      height={1080}
      defaultProps={{ index: 0, carre: true } as CarrouselProps}
    />

    {/* Export pour debug : la liste des styles disponibles */}
    {Object.values(STYLES).length ? null : null}
  </>
);
