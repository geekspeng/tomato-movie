import { ReactNode, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { proxiedTmdbImage } from "@/backend/helpers/catalogApi";
import { MWMediaType } from "@/backend/metadata/types/mw";
import { TMDBContentTypes, TMDBMovieData, TMDBShowData } from "@/backend/metadata/types/tmdb";
import { decodeTMDBId, getEpisodes, getMediaDetails, mediaTypeToTMDB } from "@/backend/metadata/tmdb";
import { Button } from "@/components/buttons/Button";
import { Icon, Icons } from "@/components/Icon";
import { Loading } from "@/components/layout/Loading";
import { DotList } from "@/components/text/DotList";
import { useLastNonPlayerAndDetailLink } from "@/stores/history";

type AnyDetails = TMDBMovieData | TMDBShowData;

function isShow(details: AnyDetails): details is TMDBShowData {
  return "seasons" in details && Array.isArray(details.seasons);
}

function posterUrl(path: string | null, size: "w342" | "w780"): string | undefined {
  if (!path) return undefined;
  return proxiedTmdbImage(`https://image.tmdb.org/t/p/${size}${path}`);
}

export function DetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const backUrl = useLastNonPlayerAndDetailLink();
  const { media } = useParams();
  const decoded = useMemo(() => decodeTMDBId(media ?? ""), [media]);

  const [details, setDetails] = useState<AnyDetails | null>(null);
  const [errored, setErrored] = useState(false);
  const [seasonNumber, setSeasonNumber] = useState<number | null>(null);
  const [episodes, setEpisodes] = useState<Array<{ id: number; episode_number: number; title: string }> | null>(null);
  const [episodesLoading, setEpisodesLoading] = useState(false);

  useEffect(() => {
    if (!decoded) return;
    let dead = false;
    setDetails(null);
    setErrored(false);
    setSeasonNumber(null);
    setEpisodes(null);
    getMediaDetails<TMDBContentTypes, AnyDetails>(decoded.id, mediaTypeToTMDB(decoded.type))
      .then((data) => {
        if (dead) return;
        setDetails(data);
        if (isShow(data)) {
          const seasons = data.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0);
          const preferred = seasons.find((s) => s.season_number === 1) ?? seasons[0];
          if (preferred) setSeasonNumber(preferred.season_number);
        }
      })
      .catch(() => {
        if (!dead) setErrored(true);
      });
    return () => {
      dead = true;
    };
  }, [decoded]);

  useEffect(() => {
    if (!decoded || !details || !isShow(details) || seasonNumber === null) return;
    let dead = false;
    setEpisodesLoading(true);
    setEpisodes(null);
    getEpisodes(decoded.id, seasonNumber)
      .then((eps) => {
        if (!dead) setEpisodes(eps);
      })
      .catch(() => {
        if (!dead) setEpisodes([]);
      })
      .finally(() => {
        if (!dead) setEpisodesLoading(false);
      });
    return () => {
      dead = true;
    };
  }, [decoded, details, seasonNumber]);

  if (!decoded) {
    return (
      <div className="flex min-h-screen items-center justify-center text-type-dimmed">{t("detail.loadFailed")}</div>
    );
  }

  const backButton = (
    <button
      type="button"
      onClick={() => navigate(backUrl)}
      className="tabbable relative z-10 mx-8 mt-6 flex items-center gap-2 text-sm font-medium text-white/80 transition-colors hover:text-white">
      <Icon icon={Icons.ARROW_LEFT} />
      {t("detail.back")}
    </button>
  );

  const mediaParam = encodeURIComponent(media ?? "");
  const playMovieLink = `/media/${mediaParam}`;
  const episodeLink = (seasonId: number, episodeId: number) =>
    `/media/${mediaParam}/${encodeURIComponent(String(seasonId))}/${encodeURIComponent(String(episodeId))}`;

  let content: ReactNode = null;
  if (errored) {
    content = (
      <div className="flex flex-col items-center gap-4 py-32 text-type-dimmed">
        <Icon icon={Icons.WARNING} className="text-4xl" />
        <p>{t("detail.loadFailed")}</p>
        <Button theme="secondary" onClick={() => window.location.reload()}>
          {t("detail.retry")}
        </Button>
      </div>
    );
  } else if (!details) {
    // 加载中：不显示错误 UI（此前会把加载中误显示成加载失败）
    content = (
      <div className="flex justify-center py-40">
        <Loading />
      </div>
    );
  } else {
    const title = "title" in details ? details.title : details.original_name;
    const year = (
      "release_date" in details ? details.release_date : "first_air_date" in details ? details.first_air_date : ""
    ).slice(0, 4);
    const rating = details.vote_average > 0 ? details.vote_average.toFixed(1) : null;
    const seasons = isShow(details) ? details.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0) : [];
    const firstEpisode = episodes && episodes.length > 0 ? episodes[0] : null;
    const seasonsWithId = isShow(details) ? details.seasons : [];

    content = (
      <div className="relative">
        <div
          className="absolute inset-x-0 top-0 h-72 bg-cover bg-center opacity-30"
          style={{ backgroundImage: posterUrl(details.backdrop_path ?? details.poster_path, "w780") ? `url(${posterUrl(details.backdrop_path ?? details.poster_path, "w780")})` : undefined }}
        />
        <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-transparent to-background-main" />

        <div className="relative mx-auto max-w-3xl px-8 pt-24">
          <div className="flex flex-col gap-6 sm:flex-row">
            {posterUrl(details.poster_path, "w342") ? (
              <img
                src={posterUrl(details.poster_path, "w342")}
                alt={title}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-72 w-48 flex-shrink-0 rounded-xl object-cover shadow-lg"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <h1 className="text-3xl font-bold text-white">{title}</h1>
              <div className="mt-3">
                <DotList
                  className="text-type-dimmed"
                  content={[
                    t(`media.types.${decoded.type === MWMediaType.MOVIE ? "movie" : "show"}`),
                    ...(year ? [year] : []),
                    ...(rating ? [`★ ${rating}`] : []),
                    ...(("genres" in details ? details.genres.map((g) => g.name) : []).slice(0, 3)),
                  ]}
                />
              </div>

              {isShow(details) && seasonsWithId.length > 0 ? (
                <div className="mt-5 flex flex-wrap gap-2">
                  {seasonsWithId
                    .filter((s) => s.season_number > 0)
                    .map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        onClick={() => setSeasonNumber(s.season_number)}
                        className={`tabbable rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                          seasonNumber === s.season_number
                            ? "bg-theme-primary text-white"
                            : "bg-background-secondary text-type-dimmed hover:text-white"
                        }`}>
                        {s.name}
                      </button>
                    ))}
                </div>
              ) : null}

              <div className="mt-6">
                {decoded.type === MWMediaType.MOVIE ? (
                  <Link to={playMovieLink}>
                    <Button theme="purple" className="flex items-center gap-2 px-8">
                      <Icon icon={Icons.PLAY} />
                      {t("detail.play")}
                    </Button>
                  </Link>
                ) : firstEpisode && seasonNumber !== null ? (
                  (() => {
                    const seasonId = seasonsWithId.find((s) => s.season_number === seasonNumber)?.id;
                    if (!seasonId) return null;
                    return (
                      <Link to={episodeLink(seasonId, firstEpisode.id)}>
                        <Button theme="purple" className="flex items-center gap-2 px-8">
                          <Icon icon={Icons.PLAY} />
                          {t("detail.play")}
                        </Button>
                      </Link>
                    );
                  })()
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-8">
            <h2 className="mb-2 font-semibold text-white">{t("detail.overview")}</h2>
            <p className="leading-relaxed text-type-text">{details.overview || t("detail.noOverview")}</p>
          </div>

          {isShow(details) ? (
            <div className="mt-8">
              <h2 className="mb-3 font-semibold text-white">{t("detail.episodes")}</h2>
              {episodesLoading ? (
                <div className="flex justify-center py-8">
                  <Loading />
                </div>
              ) : (
                <div className="grid max-h-80 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-6">
                  {(episodes ?? []).map((ep) => {
                    const seasonId = seasonsWithId.find((s) => s.season_number === seasonNumber)?.id;
                    if (!seasonId) return null;
                    return (
                      <Link key={ep.id} to={episodeLink(seasonId, ep.id)} title={ep.title}>
                        <div className="tabbable rounded-lg bg-background-secondary px-2 py-2 text-center text-sm font-medium text-type-text transition-colors hover:bg-theme-primary hover:text-white">
                          {String(ep.episode_number).padStart(2, "0")}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {backButton}
      {content}
    </div>
  );
}

export default DetailPage;
