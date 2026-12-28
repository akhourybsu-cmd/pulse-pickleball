import { Outlet, useLocation } from 'react-router-dom';
export default function SignedInSurface() {
  const location = useLocation();
  return <><div className="rounded-xl border p-5"><h1 className="text-xl font-semibold">Signed-in destination</h1><p className="break-all">{location.pathname}{location.search}{location.hash}</p></div><Outlet /></>;
}
