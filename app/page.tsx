import LifeField, { type Link } from '@/components/LifeField';

// The line and links appear under the name. An Email link copies the address instead of opening a mail app.
const NAME = 'Harikrishnan Ramadasan';
const ROLE = 'PhD researcher, VIB and Ghent University';
const LINE = 'Agentic engineering and AI for proteins and biomolecular systems.';
// One line of project names under the bio; each opens the Work page on that project.
const PROJECTS: Link[] = [
  { label: 'OPHELIA', href: '/work/#ophelia' },
  { label: 'Narsil', href: '/work/#narsil' },
  { label: 'drug formulation', href: '/work/#formulation' },
  { label: 'AI safety in science', href: '/work/#ai-safety' },
];
const LINKS: Link[] = [
  { label: 'Work', href: '/work/' },
  { label: 'GitHub', href: 'https://github.com/hramdasan' },
  { label: 'Email', href: 'mailto:harikrishnan.ramadasan@ugent.be' },
  { label: 'Scholar', href: 'https://scholar.google.com/citations?user=ECw_SJAAAAAJ&hl=en' },
  { label: 'CV', href: '/cv.pdf' },
];

export default function Home() {
  return (
    <main>
      <LifeField name={NAME} role={ROLE} line={LINE} projects={PROJECTS} links={LINKS} />
    </main>
  );
}
