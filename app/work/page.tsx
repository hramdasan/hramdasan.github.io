import type { Metadata } from 'next';
import Bifurcation, { type WorkNode } from '@/components/Bifurcation';

const WORK_DESCRIPTION =
  'Projects of Harikrishnan (Hari) Ramadasan, laid out along the bifurcation diagram of the logistic map: agentic metadata extraction, signal peptide design, drug formulation, AI safety in science and teaching.';
// Open Graph tags are not merged with the layout's, so the preview card is set in full here.
export const metadata: Metadata = {
  title: 'Work | Harikrishnan Ramadasan',
  description: WORK_DESCRIPTION,
  alternates: { canonical: '/work/' },
  openGraph: {
    type: 'website',
    url: '/work/',
    siteName: 'Harikrishnan Ramadasan',
    title: 'Work | Harikrishnan Ramadasan',
    description: WORK_DESCRIPTION,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Harikrishnan Ramadasan, written in Game of Life cells' }],
  },
  twitter: { card: 'summary_large_image', title: 'Work | Harikrishnan Ramadasan', description: WORK_DESCRIPTION, images: ['/og.png'] },
};

// One project per landmark of the period-doubling route to chaos. Edit the text and links here.
const NODES: WorkNode[] = [
  {
    id: 'ophelia', // link to it as /work/#ophelia (the old #hamlet still opens it)
    was: 'hamlet',
    label: 'Agentic engineering',
    title: 'OPHELIA',
    r: 3,
    pick: 'max',
    where: 'r = 3, the first bifurcation',
    body: 'A grounded agentic framework for proteomics metadata extraction. OPHELIA reads publications and project descriptions and turns them into structured sample metadata. It normalises terms to ontologies and checks for hallucinations, so every annotation can be traced back to its evidence.',
    links: [{ label: 'Read the preprint', href: 'https://www.biorxiv.org/content/10.64898/2026.12.18.774841v1' }],
  },
  {
    id: 'narsil', // link to it as /work/#narsil
    label: 'Signal peptide design',
    title: 'Narsil',
    r: 1 + Math.sqrt(6),
    pick: 'max',
    branch: 'upper',
    where: 'r ≈ 3.449, the second bifurcation, upper branch',
    body: 'A generative model for de novo design of signal peptides, the short sequences that guide a protein out of the cell. Better signal peptides can improve how vaccine antigens are delivered and presented, and so how well vaccines work.',
    links: [],
  },
  {
    id: 'formulation', // link to it as /work/#formulation
    label: 'Drug formulation',
    title: 'Drug formulation',
    r: 1 + Math.sqrt(6),
    pick: 'min',
    branch: 'lower',
    where: 'r ≈ 3.449, the second bifurcation, lower branch',
    body: 'Graph neural networks that predict the properties of pharmaceutical powders. Better predictions mean fewer lab experiments when choosing the ingredients that go into a pill.',
    links: [],
  },
  {
    id: 'ai-safety', // link to it as /work/#ai-safety
    label: 'AI safety in science',
    title: 'AI safety in science',
    r: 3.6786,
    pick: 'fixed',
    where: 'r ≈ 3.679, where the chaotic bands merge into one',
    body: 'AI systems are starting to run analyses and write papers. When an AI does science, how do we know it got it right? Building on OPHELIA, I am interested in grounding, evaluation and checks that tell us when AI-generated science can be trusted.',
    links: [],
  },
  {
    id: 'teaching', // link to it as /work/#teaching
    label: 'Teaching and community',
    title: 'Teaching and community',
    r: 1 + Math.sqrt(8),
    pick: 'mid',
    where: 'r ≈ 3.828, the period-3 window, order inside chaos',
    body: 'I teach at the ELIXIR AI Summer School (Aussois 2025, Barcelona 2026). Sharing tools and methods with the community is part of the work.',
    links: [],
  },
  {
    label: 'Complete chaos',
    title: 'Complete chaos',
    r: 4,
    pick: 'mid',
    where: 'r = 4, fully developed chaos',
    body: 'At r = 4 the map is chaotic everywhere: two orbits that start almost together soon have nothing in common. Not every question has a clear path yet, and that is part of research too.',
    links: [],
    mode: 'chaos',
  },
  {
    // The ending: Copernicus moved the centre; Noether says what is conserved when things turn.
    label: 'A cognitive Copernican revolution',
    title: 'A cognitive Copernican revolution',
    r: 4,
    pick: 'mid',
    where: 'after Copernicus, 1543, and Emmy Noether, 1918',
    body: 'To conserve the spirit of discovery, science still needs people who measure, verify, question and judge, rather than trusting AI blindly.',
    links: [
      { label: 'Email me', href: 'mailto:harikrishnan.ramadasan@ugent.be' },
      { label: 'CV', href: '/cv.pdf' },
    ],
    // The centre ring, and the four rings around it from the inside out: from the machinery of science to what stays human.
    core: 'AI',
    rings: ['measure', 'verify', 'question', 'judge'],
    mode: 'noether',
  },
];

export default function Work() {
  return (
    <main className="workpage">
      <header className="workhead">
        <a href="/">Hari Ramadasan</a>
        <span>Work</span>
      </header>
      <Bifurcation nodes={NODES} />
      {/* Every project as plain text, for search engines and screen readers; visitors see the same text in the notes. */}
      <section className="sr-only">
        <h1>Work of Harikrishnan (Hari) Ramadasan</h1>
        {NODES.filter((n) => n.body && n.mode !== 'chaos').map((n) => (
          <article key={n.title}>
            <h2>{n.title}</h2>
            <p>{n.body}</p>
            {n.links.filter((l) => l.href.startsWith('https:')).map((l) => <a key={l.href} href={l.href} tabIndex={-1}>{n.title}: {l.label}</a>)}
          </article>
        ))}
      </section>
    </main>
  );
}
