import PageSkeleton from '@/components/PageSkeleton';

/* This segment answers no not-found, so a boundary here cannot swallow a 404 status.
   See components/PageSkeleton for why the locale root no longer carries one. */
export default function Loading() {
  return <PageSkeleton />;
}
