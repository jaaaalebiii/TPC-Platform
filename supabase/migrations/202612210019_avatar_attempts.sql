alter table internal.photo_attempts drop constraint photo_attempts_kind_check;
alter table internal.photo_attempts add constraint photo_attempts_kind_check
 check(kind in ('process','cancel','contest_reserve','avatar'));
