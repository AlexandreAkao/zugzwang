import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="text-5xl">♟</p>
      <h1 className="mt-4 text-xl font-semibold">Página não encontrada</h1>
      <Link to="/" className="mt-4 inline-block text-accent-400 hover:underline">
        Voltar ao início
      </Link>
    </div>
  );
}
