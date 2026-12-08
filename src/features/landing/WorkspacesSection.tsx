import type { RouteKey } from "../../types/models";
import { assetUrl } from "../../utils/assetUrl";
import { ecosystemRoles, workspacePoints } from "./data";
import { Reveal } from "./Reveal";
import { Photo } from "./Photo";
import { Eyebrow } from "./primitives";

interface WorkspacesSectionProps {
  navigate: (route: RouteKey) => void;
}

export function WorkspacesSection({ navigate }: WorkspacesSectionProps) {
  return (
    <section id="workspaces" className="scroll-mt-20 bg-white py-24 lg:py-32">
      <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow tone="brass">Hệ sinh thái không gian làm việc phân quyền</Eyebrow>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl lg:text-5xl">
              Thực hành nghiệp vụ. Thẩm định bằng chứng.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-slate sm:text-lg">
              Mỗi vai trò trong hệ thống BA-VES sở hữu không gian làm việc chuyên biệt, phối hợp khép kín từ thiết kế kịch bản, thực hành mô phỏng đến thẩm định năng lực chuẩn BABOK®.
            </p>
          </div>
        </Reveal>

        <div className="mt-16 grid gap-8 lg:grid-cols-2">
          <Reveal variant="left" className="flex">
            <article className="flex w-full flex-col overflow-hidden rounded-3xl border border-slate/15 bg-offwhite">
              <Photo
                src={assetUrl("/images/landing/workspace-learner.webp")}
                alt="Learners collaborating on a business analysis workspace"
                ratio="aspect-[16/10]"
              />
              <div className="flex flex-1 flex-col p-8 lg:p-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-brass">Không gian học viên</p>
                <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-navy lg:text-3xl">
                  Thực hành vai trò BA thực thụ.
                </h3>
                <p className="mt-4 leading-relaxed text-slate">
                  Thực hiện kịch bản từ đầu đến cuối mà không có kịch bản mẫu định sẵn, được đánh giá dựa trên lập luận và bằng chứng thu thập.
                </p>
                <ul className="mt-6 space-y-3">
                  {workspacePoints.learner.map((point) => (
                    <li key={point} className="flex gap-3 text-[15px] leading-relaxed text-navy">
                      <span aria-hidden="true" className="mt-2.5 h-px w-5 shrink-0 bg-brass" />
                      {point}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => navigate("download")}
                  className="group mt-8 inline-flex w-fit items-center gap-2 rounded-full border-2 border-navy px-6 py-3 text-sm font-bold text-navy transition-colors hover:bg-navy hover:text-white cursor-pointer"
                >
                  Tải BA-VES Desktop cho Sinh viên
                  <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                    →
                  </span>
                </button>
              </div>
            </article>
          </Reveal>

          <Reveal variant="right" delay={100} className="flex">
            <article className="flex w-full flex-col overflow-hidden rounded-3xl bg-navy-deep text-white">
              <div className="relative">
                <img
                  src={assetUrl("/images/landing/workspace-instructor.webp")}
                  alt="Instructors reviewing evidence and submissions together"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/10] h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-deep/50 to-transparent" aria-hidden="true" />
              </div>
              <div className="flex flex-1 flex-col p-8 lg:p-10">
                <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-brass">Không gian giảng viên</p>
                <h3 className="mt-3 font-display text-2xl font-bold tracking-tight lg:text-3xl">
                  Thiết kế kịch bản. Quản lý lớp học.
                </h3>
                <p className="mt-4 leading-relaxed text-mist/80">
                  Biên soạn kịch bản mô phỏng đa miền, tổ chức lớp học, giao bài tập và theo dõi năng lực chuẩn BABOK® của từng học viên.
                </p>
                <ul className="mt-6 space-y-3">
                  {workspacePoints.instructor.map((point) => (
                    <li key={point} className="flex gap-3 text-[15px] leading-relaxed text-mist/90">
                      <span aria-hidden="true" className="mt-2.5 h-px w-5 shrink-0 bg-brass" />
                      {point}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => navigate("login")}
                  className="group mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-navy transition-colors hover:bg-offwhite cursor-pointer"
                >
                  Đăng nhập không gian giảng viên
                  <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                    →
                  </span>
                </button>
              </div>
            </article>
          </Reveal>
        </div>

        <Reveal variant="up" delay={140}>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {ecosystemRoles.map((item) => (
              <div
                key={item.badge}
                className="rounded-2xl border border-slate/15 bg-offwhite/70 p-6 lg:p-7"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-brass">
                  {item.badge}
                </p>
                <h4 className="mt-2 font-display text-lg font-bold tracking-tight text-navy">
                  {item.title}
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-slate">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}