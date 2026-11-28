alter table public.quizzes
  drop constraint if exists quizzes_purpose_check;

alter table public.quizzes
  add constraint quizzes_purpose_check
    check (purpose in ('practice', 'pre_test', 'post_test'));
