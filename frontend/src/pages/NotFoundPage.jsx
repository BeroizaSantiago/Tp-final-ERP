import { Link } from 'react-router-dom'

import { OutlinedIcon } from '../components/icons'
import { HOME_PATH } from '../lib/routes'
import './not-found.css'

/** Ruta inexistente dentro de la SPA. */
export function NotFoundPage() {
  return (
    <main className="not-found" aria-labelledby="not-found-title">
      <h1 className="visually-hidden" id="not-found-title">Error 404 · Página no encontrada</h1>

      <div className="not-found__scene">
        <img
          className="not-found__image"
          src={`${import.meta.env?.BASE_URL ?? '/'}assets/img/errors/not-found.png`}
          width="1672"
          height="941"
          alt="La página que buscás no existe o puede haber sido movida."
        />
        <Link className="not-found__home" to={HOME_PATH} replace>
          <OutlinedIcon name="home" size="1.3em" />
          Volver al inicio
        </Link>
      </div>
    </main>
  )
}
