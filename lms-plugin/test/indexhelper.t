#!/usr/bin/perl
# The library index's helper program (item 241; AlbumRows.pm, Facts.pm, IndexHelper.pl, IndexJob.pm), on a REAL SQLite
# stand-in of Lyrion's database (the columns its albums query and the facts read), in WAL mode as Lyrion keeps it:
#   - the rows are Lyrion's albums rows: its join, its order, the disc in the title, favorites_url, artwork, release type;
#   - the program, run for real, reads the database READ-ONLY while a writer (the scanner) holds a write open — the writer
#     is never held up — and writes the rows where IndexDisk.pm keeps them, with their facts and the plays;
#   - it fails cleanly (a reason, no rows), and IndexJob.pm starts it, watches it and hands back its rows, or nothing
#     (the build on Lyrion's thread then), resting after a failure.
use strict;
use warnings;
use FindBin;
use File::Temp qw(tempdir);
use File::Path qw(mkpath);
use Digest::MD5;
use DBI;
use POSIX ();

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $tmp = tempdir(CLEANUP => 1);
my $lib = "$tmp/lib";
mkpath("$lib/Plugins");
symlink("$FindBin::Bin/../MallardHelper", "$lib/Plugins/MallardHelper") or die "symlink: $!";
unshift @INC, $lib;

my (@timers, %prefs);
{ no warnings 'once';
	$INC{$_} = 1 for qw(Slim/Utils/Timers.pm);
	*Slim::Utils::Timers::setTimer = sub { push @timers, $_[2] };
	*Slim::Utils::Prefs::preferences = sub { bless {}, 'Prefs' };
	*Prefs::get = sub { $prefs{ $_[1] } };
	*Slim::Utils::Strings::string = sub { { DISC => 'Disc', OF => 'of', KBPS => 'kbps' }->{ $_[0] } };
	*Slim::Utils::OSDetect::getOS = sub { bless {}, 'OS' };
	*OS::sqlHelperClass = sub { 'Helper' };
	*Helper::dbFile = sub { "$tmp/prefs/persist.db" };
	*Helper::collate = sub { 'COLLATE perllocale ' };
	*Slim::Utils::OSDetect::dirsFor = sub { "$tmp/strings" };
}
# Proc::Background (Lyrion bundles it; plain Perl hasn't): a fork and exec, as it does on Unix
{ package Proc::Background;
	$INC{'Proc/Background.pm'} = 1;
	our $started = 0;
	sub new { my ($c, @a) = @_; $started++; my $pid = fork(); die "fork: $!" unless defined $pid; if (!$pid) { exec(@a) or POSIX::_exit(99) } bless { pid => $pid }, $c }
	sub alive { my $s = shift; return 0 if $s->{done}; my $r = waitpid($s->{pid}, POSIX::WNOHANG()); return 1 if $r == 0; $s->{done} = 1; $s->{status} = $?; 0 }
	sub die { kill 9, $_[0]{pid} }
}

require Plugins::MallardHelper::AlbumRows;
require Plugins::MallardHelper::Facts;
require Plugins::MallardHelper::IndexDisk;
require Plugins::MallardHelper::IndexJob;

# ---- Lyrion's database, a stand-in: albums, contributors, tracks, genres; the plays in persist.db --------------------
mkpath(["$tmp/cache", "$tmp/prefs"]);
my $dbfile = "$tmp/cache/library.db";
my $w = DBI->connect("dbi:SQLite:dbname=$dbfile", '', '', { RaiseError => 1, PrintError => 0, AutoCommit => 1 });
$w->do('PRAGMA journal_mode = WAL');
$w->do($_) for (
	'CREATE TABLE albums (id INTEGER PRIMARY KEY, title TEXT, titlesort TEXT, titlesearch TEXT, disc INT, discc INT, year INT, artwork TEXT, compilation INT, release_type TEXT, extid TEXT, contributor INT)',
	'CREATE TABLE contributors (id INTEGER PRIMARY KEY, name TEXT)',
	'CREATE TABLE tracks (id INTEGER PRIMARY KEY, album INT, urlmd5 TEXT, audio INT, content_type TEXT, bitrate INT, vbr_scale INT, samplerate INT, samplesize INT, tracknum INT, disc INT, added_time INT, channels INT)',
	'CREATE TABLE genres (id INTEGER PRIMARY KEY, name TEXT)',
	'CREATE TABLE genre_track (genre INT, track INT)');
my $ia = $w->prepare('INSERT INTO albums (id, title, titlesort, disc, discc, year, artwork, compilation, release_type, extid, contributor) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
my $u = sub { my $s = shift; utf8::encode($s); $s };   # Lyrion's database holds UTF-8 bytes (its handle isn't sqlite_unicode)
#            id title                            titlesort         disc discc year  artwork               comp  type     extid              contributor
$ia->execute(@$_) for (
	[1, 'Kid A',                            'KID A',          undef, undef, 2000, 'abcd1234',          0,    'ALBUM', undef,             1],
	[2, $u->("\x{c1}g\x{e6}tis byrjun"),    'AGAETIS BYRJUN', undef, undef, undef, 'https://x/c.jpg',  undef, undef,  undef,             2],
	[3, 'Mezzanine',                        'MEZZANINE',      1,     2,     1998, undef,               0,    'ALBUM', undef,             3],
	[4, 'Mezzanine',                        'MEZZANINE',      2,     2,     1998, undef,               0,    'ALBUM', undef,             3],
	[5, 'Discovery (Disc 1)',               'DISCOVERY',      1,     2,     2001, undef,               0,    'ALBUM', undef,             5],
	[6, 'One Disc',                         'ONE DISC',       1,     1,     2010, undef,               0,    'EP',    undef,             5],
	[7, 'Nobody',                           'NOBODY',         undef, undef, 1999, undef,               0,    'ALBUM', undef,             99],   # no contributor row: Lyrion's join leaves it out
	[8, 'Rock & Roll (Live)!',              'ROCK AND ROLL',  undef, undef, 1980, undef,               1,    'LIVE',  'qobuz:album:123', 4],
	[9, 'Ten',                              'TEN',            3,     10,    1991, undef,               0,    'ALBUM', undef,             1]);
$w->do('INSERT INTO contributors VALUES (?,?)', undef, @$_) for ([1, 'Radiohead'], [2, $u->("Sigur R\x{f3}s")], [3, 'Massive Attack'], [4, 'AC/DC'], [5, 'Daft Punk']);
$w->do('INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', undef, @$_) for (
	[1, 1, 'k1', 1, 'flc', 1411000, undef, 44100, 16, 1, 1, 1700000000, 2],
	[2, 8, 'r1', 1, 'mp3', 320000, undef, 44100, undef, 1, 1, 1710000000, 2]);
$w->do('INSERT INTO genres VALUES (1, ?)', undef, 'Electronic');
$w->do('INSERT INTO genre_track VALUES (1, 1)');
{
	my $p = DBI->connect("dbi:SQLite:dbname=$tmp/prefs/persist.db", '', '', { RaiseError => 1, PrintError => 0 });
	$p->do('PRAGMA journal_mode = WAL');
	$p->do('CREATE TABLE tracks_persistent (id INTEGER PRIMARY KEY, urlmd5 TEXT, playcount INT, lastplayed INT, added INT)');
	$p->do('INSERT INTO tracks_persistent (urlmd5, playcount, lastplayed, added) VALUES (?,?,?,?)', undef, 'k1', 5, 1730000000, 1500000000);
	$p->disconnect;
}

# ---- the rows, as Lyrion's albums query makes them ------------------------------------------------------------------
my $rows = Plugins::MallardHelper::AlbumRows::page($w, 0, 100, {});
my %by = map { $_->{id} => $_ } @$rows;
ok('Lyrion\'s count: albums joined to their contributor (one without is left out)', Plugins::MallardHelper::AlbumRows::count($w) == 8 && !$by{7});
ok('ordered by titlesort, then disc (' . join(',', map { $_->{id} } @$rows) . ')', join(',', map { $_->{id} } @$rows) eq '2,5,1,3,4,6,8,9');
ok('a page: LIMIT start, count', join(',', map { $_->{id} } @{ Plugins::MallardHelper::AlbumRows::page($w, 2, 2, {}) }) eq '1,3');
ok('the title and artist as characters (Lyrion decodes them)', $by{2}{album} eq "\x{c1}g\x{e6}tis byrjun" && $by{2}{artist} eq "Sigur R\x{f3}s" && $by{2}{artist_id} == 2);
ok('the disc in the title, Lyrion\'s words (' . $by{3}{album} . ' / ' . $by{9}{album} . ')', $by{3}{album} eq 'Mezzanine (Disc 1 of 2)' && $by{4}{album} eq 'Mezzanine (Disc 2 of 2)' && $by{9}{album} eq 'Ten (Disc  3 of 10)');
ok('…none for one disc, nor when the title already says Disc N', $by{6}{album} eq 'One Disc' && $by{5}{album} eq 'Discovery (Disc 1)' && $by{1}{album} eq 'Kid A');
ok('…none when Lyrion groups discs; its translated words otherwise',
	Plugins::MallardHelper::AlbumRows::page($w, 3, 1, { groupdiscs => 1 })->[0]{album} eq 'Mezzanine'
	&& Plugins::MallardHelper::AlbumRows::page($w, 3, 1, { disc => 'Disque', of => 'sur' })->[0]{album} eq 'Mezzanine (Disque 1 sur 2)');
ok('favorites_url: Lyrion\'s db: address, escaped as its URI::Escape (' . $by{2}{favorites_url} . ')',
	$by{2}{favorites_url} eq 'db:album.title=%C3%81g%C3%A6tis%20byrjun&contributor.name=Sigur%20R%C3%B3s');
ok('…the extid when there is one', $by{8}{favorites_url} eq 'qobuz:album:123' && $by{8}{extid} eq 'qobuz:album:123' && !exists $by{1}{extid});
ok('an http artwork is artwork_url, any other artwork_track_id', $by{2}{artwork_url} eq 'https://x/c.jpg' && !exists $by{2}{artwork_track_id} && $by{1}{artwork_track_id} eq 'abcd1234' && !exists $by{3}{artwork_track_id});
ok('a value Lyrion leaves undefined is left out (year, release type, compilation)', !exists $by{2}{year} && !exists $by{2}{release_type} && !exists $by{2}{compilation} && $by{1}{year} == 2000);
ok('release types as Lyrion has them; ALBUM for every one while it ignores them',
	$by{8}{release_type} eq 'LIVE' && $by{8}{compilation} == 1
	&& join(',', map { $_->{release_type} } @{ Plugins::MallardHelper::AlbumRows::page($w, 0, 100, { ignoreReleaseTypes => 1 }) }) eq 'ALBUM,ALBUM,ALBUM,ALBUM,ALBUM,ALBUM,ALBUM,ALBUM');
ok('a collation that isn\'t one name is never put in the SQL', @{ Plugins::MallardHelper::AlbumRows::page($w, 0, 100, { collate => 'COLLATE x; DROP TABLE albums' }) } == 8);
my $pretty = Plugins::MallardHelper::Facts::prettyLike('kbps');
ok('a bitrate in Lyrion\'s words: CBR/VBR only for a lossy format', $pretty->(1411000, undef, 'flc') eq '1411kbps' && $pretty->(320000, undef, 'mp3') eq '320kbps CBR'
	&& $pretty->(256000, 1, 'aac') eq '256kbps VBR' && !defined $pretty->(0, undef, 'mp3'));

# ---- the program, run for real -------------------------------------------------------------------------------------
my $script = "$FindBin::Bin/../MallardHelper/IndexHelper.pl";
sub md5 { my $f = shift; open(my $fh, '<', $f) or return ''; binmode $fh; Digest::MD5->new->addfile($fh)->hexdigest }
sub jobFile {
	my (%j) = @_;
	my $file = "$tmp/job.txt";
	open(my $fh, '>', $file) or die; print $fh map { "inc\t$_\n" } $lib, @INC; print $fh map { "$_\t$j{$_}\n" } sort keys %j; close $fh;
	return $file;
}
my $out = "$tmp/cache/rows.json";
my %job = (db => $dbfile, persist => "$tmp/prefs/persist.db", out => $out, collate => 'COLLATE perllocale ', lyrion => '1700|8', groupdiscs => 0, disc => 'Disc', of => 'of', kbps => 'kbps', page => 3);
# the scanner writing meanwhile: a write transaction held open for the whole run
$w->begin_work;
$w->do("INSERT INTO albums (id, title, titlesort, contributor) VALUES (10, 'Scanning', 'SCANNING', 1)");
my $before = md5($dbfile);
my $code = system($^X, $script, jobFile(%job)) >> 8;
my ($r, $f, $ly) = Plugins::MallardHelper::IndexDisk::read($out);
ok("the program ends well (exit $code) and its rows are where IndexDisk reads them", $code == 0 && $r && @$r == 8 && $ly eq '1700|8');
ok('…read beside a write the scanner holds open: the committed rows only, and the database file untouched', !grep({ $_->{id} eq '10' } @$r) && md5($dbfile) eq $before);
my $commit = eval { $w->commit; 1 };
ok('…and the scanner\'s write commits after it: never held up', $commit);
my %rb = map { $_->{id} => $_ } @$r;
ok('the index\'s rows, in Lyrion\'s order and its offsets', join(',', map { $_->{id} } @$r) eq '2,5,1,3,4,6,8,9' && $rb{2}{offset} == 0 && $rb{9}{offset} == 7 && $rb{3}{title} eq 'Mezzanine (Disc 1 of 2)');
ok('…their facts, with the plays and the date from Lyrion\'s persistent database', $f->{1}{playcount} == 5 && $f->{1}{added} == 1500000000 && $f->{1}{genre} eq 'Electronic' && $f->{8}{bitrate} eq '320kbps CBR');
ok('…the title and artist as characters, through the JSON', $rb{2}{title} eq "\x{c1}g\x{e6}tis byrjun" && $rb{2}{subtitle} eq "Sigur R\x{f3}s");
ok('its progress as it went, and no half-written file left', -f "$out.progress" && do { open(my $pf, '<', "$out.progress"); my $v = <$pf>; $v == 1 } && !-e "$out.tmp");
unlink $out, "$out.progress";
$code = system($^X, $script, jobFile(%job, collate => 'COLLATE xx_XX ')) >> 8;
($r) = Plugins::MallardHelper::IndexDisk::read($out);
ok('a collation that can\'t be loaded here: Lyrion\'s fallback, never a failure', $code == 0 && $r && @$r == 9);
unlink $out;
$code = system($^X, $script, jobFile(%job, db => "$tmp/nothere.db")) >> 8;
my $err = do { open(my $ef, '<', "$out.err"); local $/; $ef ? <$ef> : '' };
ok("no database: a failure with its reason ($code, " . (($err // "") =~ s/\s+\z//r) . "), no rows", $code == 1 && ($err // '') =~ /no library database/ && !-e $out);
unlink "$out.err";
$code = system($^X, $script, "$tmp/nojob.txt") >> 8;
ok('no job: it ends at once', $code == 2);

# ---- IndexJob.pm: started, watched a timer at a time, its rows handed back --------------------------------------------
%prefs = (dbsource => 'dbi:SQLite:dbname=%s', cachedir => "$tmp/cache", librarycachedir => "$tmp/cache", groupdiscs => 1);
sub drain { my $n = 0; while (my $t = shift @timers) { select(undef, undef, undef, 0.05); $t->(); last if ++$n > 400 } }
my @got;
my $started = Plugins::MallardHelper::IndexJob::start('1700|9', sub { @got = @_ }, sub {});
ok('started with Lyrion\'s perl', $started == 1 && $Proc::Background::started == 1 && Plugins::MallardHelper::IndexJob::running());
ok('…one at a time', Plugins::MallardHelper::IndexJob::start('x', sub {}, sub {}) == 0 && $Proc::Background::started == 1);
drain();
ok('its rows handed back, Lyrion\'s prefs used (discs grouped), its file named', $got[0] && @{ $got[0] } == 9 && $got[0][3]{title} eq 'Mezzanine' && $got[1]{1}{playcount} == 5 && $got[2] eq "$tmp/cache/mallard-index-helper.json");
ok('…its job and progress files gone; not running', !-e "$tmp/cache/mallard-index-helper.job" && !-e "$tmp/cache/mallard-index-helper.json.progress" && !Plugins::MallardHelper::IndexJob::running());
Plugins::MallardHelper::IndexDisk::adopt($got[2]);
ok('adopted, its file is the one kept on disk (item 243)', -f "$tmp/cache/mallard-index-rows.json" && !-e $got[2] && (Plugins::MallardHelper::IndexDisk::read())[2] eq '1700|9');

rename $dbfile, "$dbfile.away";
@got = ('not called');
$started = Plugins::MallardHelper::IndexJob::start('x', sub { @got = @_ }, sub {});
ok('no database file: not started (the build on Lyrion\'s thread)', $started == 0);
rename "$dbfile.away", $dbfile;
$prefs{groupdiscs} = 0;
{ no warnings 'redefine'; *Helper::dbFile = sub { die "no persistent folder\n" }; }
# a program that fails: its job names a database that isn't one
$prefs{librarycachedir} = "$tmp/junk";
mkpath("$tmp/junk"); open(my $junk, '>', "$tmp/junk/library.db"); print $junk "not a database at all, just words"; close $junk;
$started = Plugins::MallardHelper::IndexJob::start('x', sub { @got = @_ }, sub {});
drain();
ok('a program that fails: nothing handed back (the build on Lyrion\'s thread)', $started == 1 && @got == 0);
$prefs{librarycachedir} = "$tmp/cache";
ok('…and it rests: not started again at once', Plugins::MallardHelper::IndexJob::start('x', sub {}, sub {}) == 0);

print "\n$pass/" . ($pass + $fail) . " index helper tests passed.\n";
exit($fail ? 1 : 0);
