import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { EDITEUR } from "@/lib/editeur";

const Bloc = ({ titre, children }: { titre: string; children: React.ReactNode }) => (
  <section>
    <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">{titre}</h2>
    {children}
  </section>
);

const MentionsLegalesPage = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <SEOHead title={'Mentions légales | GOLDEALS CLUB'} description={'Éditeur du site goldealsclub.com (Goldy Consulting SASU), hébergement et contact.'} canonical="https://www.goldealsclub.com/mentions-legales" />
    <div className="container mx-auto px-4 py-16 max-w-2xl">
      <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-8">Mentions légales</h1>

      <div className="space-y-8 font-body text-sm text-foreground/70 leading-relaxed">
        <Bloc titre="Éditeur du site">
          <p>
            Le site <strong className="text-foreground">goldealsclub.com</strong> (GOLDEALS CLUB) est édité par :
          </p>
          <ul className="mt-3 space-y-1">
            <li><strong className="text-foreground">{EDITEUR.raisonSociale}</strong>, {EDITEUR.forme} au capital de {EDITEUR.capital}</li>
            <li>Siège social : {EDITEUR.adresse}</li>
            <li>SIREN : {EDITEUR.siren} — {EDITEUR.rcs}</li>
            <li>N° TVA intracommunautaire : {EDITEUR.tva}</li>
            <li>Code APE : {EDITEUR.ape}</li>
            <li>
              Contact :{" "}
              <a href={`mailto:${EDITEUR.email}`} className="underline hover:text-foreground">{EDITEUR.email}</a>
            </li>
          </ul>
        </Bloc>

        <Bloc titre="Directeur de la publication">
          <p>{EDITEUR.directeurPublication}, en qualité de Président.</p>
        </Bloc>

        <Bloc titre="Hébergement">
          <p>
            Site hébergé par <strong className="text-foreground">Vercel Inc.</strong>, 440 N Barranca Ave #4133,
            Covina, CA 91723, États-Unis —{" "}
            <a href="https://vercel.com" className="underline hover:text-foreground" rel="noopener" target="_blank">vercel.com</a>.
          </p>
          <p className="mt-2">
            Base de données et comptes utilisateurs : <strong className="text-foreground">Supabase Inc.</strong>{" "}—{" "}
            <a href="https://supabase.com" className="underline hover:text-foreground" rel="noopener" target="_blank">supabase.com</a>.
          </p>
        </Bloc>

        <Bloc titre="Activité et liens affiliés">
          <p>
            GOLDEALS CLUB est un site de bons plans sneakers et streetwear : une sélection de produits soldés chez des
            boutiques en ligne partenaires. Nous ne vendons aucun produit : les offres renvoient vers ces boutiques, qui
            restent seules responsables de la vente, de la livraison et du service après-vente. Seules les boutiques
            partenaires apparaissent sur le site ; les offres sont classées selon la remise, la marque et la popularité
            des articles, et aucun emplacement n'est payé par les boutiques.
          </p>
          <p className="mt-2">
            Les liens vers les boutiques sont des <strong className="text-foreground">liens affiliés</strong> (réseaux
            Awin et Daisycon notamment) : nous touchons une commission si vous achetez après avoir cliqué. Cela ne change rien au
            prix que vous payez. Ces informations
            sont fournies au titre de l'article L. 111-7 du Code de la consommation.
          </p>
        </Bloc>

        <Bloc titre="Propriété intellectuelle">
          <p>
            La marque GOLDEALS CLUB, le design et les contenus éditoriaux du site sont la propriété de{" "}
            {EDITEUR.raisonSociale}. Les photos et noms de produits appartiennent à leurs marques et vendeurs
            respectifs.
          </p>
        </Bloc>

        <Bloc titre="Données personnelles">
          <p>
            Le responsable du traitement est {EDITEUR.raisonSociale}. Le détail des données collectées et de vos droits
            figure dans notre <a href="/privacy" className="underline hover:text-foreground">politique de confidentialité</a>.
            Vous pouvez aussi saisir la CNIL (cnil.fr).
          </p>
        </Bloc>

        <p className="text-xs text-foreground/40">Dernière mise à jour : décembre 2026</p>
      </div>
    </div>
    <Footer />
  </div>
);

export default MentionsLegalesPage;
