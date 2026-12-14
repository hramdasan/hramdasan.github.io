import LifeField, { type Link } from '@/components/LifeField';

// The line and links appear under the name. An Email link copies the address instead of opening a mail app.
const NAME = 'Hari Ramadasan';
const LINE = 'AI, agentic systems engineering, and machine learning for proteins and molecular systems.';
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
      <LifeField name={NAME} line={LINE} links={LINKS} />
    </main>
  );
}
