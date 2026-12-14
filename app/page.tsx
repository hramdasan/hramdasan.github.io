import LifeField, { type Link } from '@/components/LifeField';

// Edit these before publishing. The line and links appear under the name.
const NAME = 'Hari Ramadasan';
const LINE = 'Computational proteomics at VIB and Ghent University.';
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
