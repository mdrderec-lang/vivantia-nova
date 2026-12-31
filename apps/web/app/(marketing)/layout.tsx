/**
 * Pass-through on purpose: each marketing page renders VivantiaShell itself
 * so the homepage can ship two static locales (`/` en, `/ar` ar) with
 * matching server HTML. No session is read, so pages stay cacheable.
 */
function SiteLayout(props: React.PropsWithChildren) {
  return props.children;
}

export default SiteLayout;
