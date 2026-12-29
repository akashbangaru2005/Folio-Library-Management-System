create table if not exists members(
 username varchar(40) primary key, display_name varchar(80) not null,
 password_hash varchar(100) not null, kind varchar(12) not null);
create table if not exists books(
 id bigint generated always as identity primary key, title varchar(140) not null,
 author varchar(100) not null, category varchar(45) not null, copies int check(copies>0),
 unique(title,author));
create table if not exists loans(
 id bigint generated always as identity primary key,
 username varchar(40) references members(username) not null,
 book bigint references books(id) not null,
 issued date not null, due date not null, returned date);
create index if not exists circulation on loans(book,returned);
