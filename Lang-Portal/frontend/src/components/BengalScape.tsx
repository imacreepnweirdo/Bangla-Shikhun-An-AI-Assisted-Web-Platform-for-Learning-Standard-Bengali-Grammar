import bengalRiverLandscape from '@/assets/bengal-river-landscape.jpg';

/**
 * BengalScape.tsx — the Typing Tutor's play-field backdrop: a real 19th-century
 * watercolor of a calm, flat Bengal river scene (no hills — genuine delta
 * geography, unlike the earlier Rajmahal Hills painting this replaced).
 *
 * Artwork: "Isherah, Water Procession of the Image of Doorga Previous to Her
 *          Immersion at Sunset" — boats carrying the Durga idol for visarjan
 *          on a calm river at dusk, at Isherah (Ishera/Ichapur, on the
 *          Hooghly near Calcutta).
 * Artist:  William Prinsep (1794–1874), Anglo-Indian merchant and painter
 *          active in Calcutta, 1819–1850.
 * Date:    c. 1840. Medium: watercolour and gouache over graphite.
 * Source:  https://commons.wikimedia.org/wiki/File:Isherah,_Water_Procession_of_the_Image_of_Doorga_Previous_to_Her_Immersion_at_Sunset_by_William_Prinsep.jpg
 * License: Public domain (published before 1931) — no attribution is legally
 *          required, but crediting "William Prinsep, Isherah, Water
 *          Procession of the Image of Doorga Previous to Her Immersion at
 *          Sunset, c.1840" is the customary/appropriate credit line.
 *
 * A translucent scrim sits on top so falling words stay legible over the
 * painting at all times, and a very slow, subtle zoom gives the backdrop a
 * little life without distracting from gameplay.
 */
export default function BengalScape() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div
        className="bs-painting absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${bengalRiverLandscape})` }}
        role="img"
        aria-label="শান্ত বাংলার নদী-তীরের দৃশ্য — সন্ধ্যায় দুর্গা প্রতিমা বিসর্জনের নৌকা, শিল্পী: উইলিয়াম প্রিন্সেপ, আনুমানিক ১৮৪০"
      />

      {/* Legibility scrim — keeps falling words crisp against the painting */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/38 via-slate-900/20 to-slate-950/46" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(255,255,255,0.08),transparent_58%)]" />

      <style>{`
        .bs-painting { animation: bs-slow-zoom 42s ease-in-out infinite alternate; }
        @keyframes bs-slow-zoom {
          0% { transform: scale(1); }
          100% { transform: scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          .bs-painting { animation: none !important; }
        }
      `}</style>
    </div>
  );
}
