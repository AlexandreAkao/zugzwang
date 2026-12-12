import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-semibold">Abertura não encontrada</p>
      <p className="mt-1 text-sm text-zinc-400">O endereço pode estar errado ou a abertura foi removida.</p>
      <Link to="/aberturas" className="mt-4 inline-block text-sm text-accent-400 hover:underline">
        Ver todas as aberturas
      </Link>
    </div>
  );
}
