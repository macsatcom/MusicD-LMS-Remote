#!/usr/bin/perl
# Tags and bookmarks in Lyrion itself (item 154; LyrionViews.pm): each tag a library view "Tag: <name>" of its albums'
# tracks (every copy, every disc of a merged set), each bookmark with a Focus a view "Bookmark: <name>" of what it
# matches; brought up to date a minute after a change and after every scan; never while Lyrion scans.
use strict;
use warnings;
use FindBin;
use File::Temp ();
use Time::HiRes ();
use Digest::MD5 ();

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
require Plugins::MallardHelper::Favourites;
require Plugins::MallardHelper::Tags;
require Plugins::MallardHelper::Bookmarks;
require Plugins::MallardHelper::LyrionViews;
my $V = 'Plugins::MallardHelper::LyrionViews';
my $key = \&Plugins::MallardHelper::Favourites::keyFor;

# A library: OK Computer (two copies: offset 1 the main, 2 a copy), a merged two-disc set, Kid A, In Rainbows.
my @recs = (
	{ offset => 1, id => '10', title => 'OK Computer', subtitle => 'Radiohead' },
	{ offset => 2, id => '11', title => 'OK Computer (Remastered)', subtitle => 'Radiohead', versionOf => 1 },
	{ offset => 3, id => '20', title => 'The Wall', subtitle => 'Pink Floyd', partIds => ['21', '20'] },
	{ offset => 4, id => '30', title => 'Kid A', subtitle => 'Radiohead' },
	{ offset => 5, id => '40', title => 'In Rainbows', subtitle => 'Radiohead' },
);
my $ix = { records => \@recs, builtAt => 1 };
my $tags = [
	{ key => $key->('OK Computer', 'Radiohead'), tags => ['Late night', 'Rock'] },
	{ key => $key->('The Wall', 'Pink Floyd'), tags => ['rock'] },
	{ key => $key->('Not here', 'Nobody'), tags => ['Ghost'] },
];
my $bms = [
	{ id => 'bm_1', name => 'Radiohead 2000s', view => { decade => ['2000'], sort => 'year' } },
	{ id => 'bm_2', name => 'Everything', view => { sort => 'added', dir => 'desc' } },
	{ id => 'bm_3', name => 'Nothing matches', view => { genre => ['Polka'] } },
];
my $viewOf = sub { my $v = shift; ($v->{decade} || [])->[0] ? [ $recs[3], $recs[4] ] : [] };

my $plan = $V->can('plan')->($ix, $tags, $bms, $viewOf);
my %by = map { ($_->{name} => $_) } @$plan;
ok('a view per tag, then per focused bookmark (' . join(', ', map { $_->{name} } @$plan) . ')',
	join('|', map { $_->{name} } @$plan) eq 'Tag: Late night|Tag: Rock|Bookmark: Radiohead 2000s');
ok('a tag holds every copy of its albums', join(',', @{ $by{'Tag: Late night'}{ids} }) eq '10,11');
ok('one tag however it is spelled, every disc of a merged set', join(',', @{ $by{'Tag: Rock'}{ids} }) eq '10,11,20,21');
ok('a tag with no album in the library is left out', !$by{'Tag: Ghost'} && !grep { /ghost/i } map { $_->{name} } @$plan);
ok('a bookmark holds what its Focus matches', join(',', @{ $by{'Bookmark: Radiohead 2000s'}{ids} }) eq '30,40');
ok('a bookmark with no Focus (the whole library) is left out', !$by{'Bookmark: Everything'});
ok('a bookmark that matches nothing is left out', !$by{'Bookmark: Nothing matches'});
ok('ids are stable: a tag by its name, a bookmark by its id',
	$by{'Tag: Rock'}{id} eq 'mallard-tag:rock' && $by{'Bookmark: Radiohead 2000s'}{id} eq 'mallard-bookmark:bm_1');
ok('ids are numbers (JSON prints them so)', !grep { ($_ ^ $_) ne '0' } map { @{ $_->{ids} } } @$plan);

my $focused = $V->can('focused');
ok('Focus: a facet value or the listening narrows; sort and way do not',
	$focused->({ genre => ['Jazz'] }) && $focused->({ played => '6' }) && !$focused->({ played => 'any', sort => 'year', dir => 'desc' })
	&& !$focused->({ genre => [] }) && !$focused->(undef) && $focused->({ type => ['!live'] }));

my $sql = $V->can('sql');
ok('the statement Lyrion fills a view with: every track of those albums, its id as %s',
	$sql->([10, 11]) eq "INSERT OR IGNORE INTO library_track (library, track) SELECT '%s', tracks.id FROM tracks WHERE tracks.album IN (10,11)");
ok('nothing but numbers ever reaches it', $sql->(['1', "2); DROP TABLE tracks; --", 3]) =~ /IN \(1,3\)$/ && $sql->([]) =~ /IN \(NULL\)$/);

# ---- the work: only views whose TRACKS differ are filled again (item 223) ---------------------------------------------
my $changes = $V->can('changes');
my $tracksOf = { 10 => [100, 101], 11 => [110], 20 => [200], 21 => [210], 30 => [300], 40 => [400] };
my $dg = sub { $V->can('digest')->($_[0], $tracksOf) };
my $acts = sub { join '; ', map { my ($w, $e, undef, $b) = @$_; ref $e ? "$w $e->{id}" . ($b ? ' +fill' : '') : "$w $e" } @{ $_[0] } };
my $fresh = $changes->($plan, {}, {}, $tracksOf);
ok('a view Lyrion holds no rows for is registered, not filled by us: Lyrion fills an empty one itself (' . $acts->($fresh) . ')',
	$acts->($fresh) eq 'register mallard-tag:late night; register mallard-tag:rock; register mallard-bookmark:bm_1');
my %held = ('mallard-tag:late night' => $dg->([10, 11]), 'mallard-tag:rock' => 'stale', 'mallard-bookmark:bm_1' => '');
ok('after a restart: rows still right → registered only; rows of other tracks → filled again (' . $acts->($changes->($plan, {}, \%held, $tracksOf)) . ')',
	$acts->($changes->($plan, {}, \%held, $tracksOf)) eq 'register mallard-tag:late night; register mallard-tag:rock +fill; register mallard-bookmark:bm_1');
my %mine = map { ($_->{id} => { ids => join(',', @{ $_->{ids} }), rows => $dg->($_->{ids}), name => $_->{name} }) } @$plan;
ok('nothing moved: nothing done', !@{ $changes->($plan, \%mine, {}, $tracksOf) });
ok('a track of one album moved (a scan): only the views holding it are filled again, where they are',
	$acts->($changes->($plan, \%mine, {}, { %$tracksOf, 20 => [201] })) eq 'change mallard-tag:rock +fill');
ok('a name changed alone: renamed, nothing filled',
	$acts->($changes->([ map { +{ %$_, name => $_->{name} =~ s/Rock/ROCK/r } } @$plan ], \%mine, {}, $tracksOf)) eq 'change mallard-tag:rock');
ok('a view no longer wanted is taken away first',
	$acts->($changes->([ @$plan[1, 2] ], \%mine, {}, $tracksOf)) eq 'unregister mallard-tag:late night');
my $wide = $V->can('plan')->($ix, [{ key => $key->('Kid A', 'Radiohead'), tags => ["\x{420}\x{43e}\x{43a}"] }], [], sub { [] });
ok('a tag past Latin-1 (Cyrillic) gets an id Lyrion can take (md5_hex of it would die): its UTF-8 bytes',
	$wide->[0]{id} eq "mallard-tag:\xd1\x80\xd0\xbe\xd0\xba" && eval { Digest::MD5::md5_hex($wide->[0]{id}); 1 } && $wide->[0]{name} eq "Tag: \x{420}\x{43e}\x{43a}");
ok('any other id is as it was (a view kept across the change)', $V->can('safeId')->("mallard-tag:caf\x{e9}") eq "mallard-tag:caf\x{e9}");

# ---- Lyrion's side, on stand-ins ----------------------------------------------------------------------------------
my (%libs, @did, @timers, $scanning, %docs, $sub, $wiped, $files, %rows, $now, $inIdle);
my $dir = File::Temp::tempdir(CLEANUP => 1);
{ no warnings qw(once redefine);
	*Slim::Music::VirtualLibraries::registerLibrary = sub { my $a = $_[1]; $libs{ $a->{id} } = { %$a }; push @did, "register $a->{id}"; Time::HiRes::sleep(0.004); 1 };
	*Slim::Music::VirtualLibraries::unregisterLibrary = sub { push @did, "unregister $_[1]" . ($_[2] ? ' keep' : ''); delete $libs{ $_[1] } };
	# a fill runs Lyrion's loop once (its progress handler calls main::idleStreams): every timer that is due fires there
	*Slim::Music::VirtualLibraries::rebuild = sub { push @did, "rebuild $_[1]"; main::idleStreams() };
	*Slim::Music::VirtualLibraries::getRealId = sub { $libs{ $_[1] } ? $_[1] : undef };
	*Slim::Music::VirtualLibraries::getLibrary = sub { $libs{ $_[1] // '' } };
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Control::Queries::wipeCaches = sub { $wiped++ };
	*Slim::Utils::Timers::setTimer = sub { push @timers, { at => $_[1], code => $_[2] } };
	*Slim::Utils::Timers::killTimers = sub { my $code = $_[1]; @timers = grep { $_->{code} != $code } @timers };
	*Slim::Utils::Prefs::preferences = sub { bless {}, 'PrefsStandIn' };
	*PrefsStandIn::get = sub { $dir };
	*Slim::Control::Request::subscribe = sub { $sub = $_[0] };
	*Plugins::MallardHelper::Index::current = sub { $ix };
	*Plugins::MallardHelper::Index::ready = sub { $_[0]->($ix) };
	*Plugins::MallardHelper::Store::view = sub { @{ $docs{ $_[0] } || [undef, 0] } };
	*Plugins::MallardHelper::ApiTags::tagsFor = sub { sub { [] } };
	# the tags as read (item 157): the stored document with the files' rows laid in, and its revision with theirs
	*Plugins::MallardHelper::ApiTags::view = sub { my ($d, $r) = @{ $docs{tags} }; ({ albums => [ @{ $d->{albums} }, @{ $files || [] } ] }, $r) };
	*Plugins::MallardHelper::ApiTags::revision = sub { $docs{tags}[1] . '.' . ($files ? 0 + (map { @{ $_->{tags} } } @$files) : 0) };
	*Plugins::MallardHelper::ApiLabels::labelName = sub { $_[0] };
	*Plugins::MallardHelper::Views::libraryView = sub { $viewOf->($_[1]) };
	*Plugins::MallardHelper::LyrionViews::_tracksOf = sub { $tracksOf };
	*Plugins::MallardHelper::LyrionViews::_held = sub { +{ map { ($_ => $rows{$_} // '') } @{ $_[0] } } };
	*Plugins::MallardHelper::LyrionViews::_drop = sub { push @did, "drop $_[0]" };
}
# Lyrion's loop run once from inside its own work (a NAMED sub, as Lyrion's: Nested looks for it by name)
sub main::idleStreams { return if $inIdle; $inIdle = 1; due(); $inIdle = 0 }
sub due { my @t = grep { $_->{at} <= Time::HiRes::time() } @timers; my %f = map { ($_ => 1) } @t; @timers = grep { !$f{$_} } @timers; $_->{code}->() for @t; 0 + @t }
my $look = \&Plugins::MallardHelper::LyrionViews::_look;
my $step = \&Plugins::MallardHelper::LyrionViews::_step;
sub fire { my @t = grep { $_->{code} == $look } @timers; @timers = grep { $_->{code} != $look } @timers; $_->{code}->() for @t }
sub steps { my $n = 0; while (my @t = grep { $_->{code} == $step } @timers) { @timers = grep { $_->{code} != $step } @timers; $_->{code}->() for @t; $n++ } $n }
sub look { fire(); steps() }
%docs = (tags => [{ albums => $tags }, 3], bookmarks => [{ bookmarks => $bms }, 5]);

# Lyrion restarted: it holds rows for Late night (right) and Rock (of other tracks), and a view of ours no longer wanted
open(my $kf, '>', "$dir/mallard-views.json") or die; print $kf '{"ids":["mallard-tag:old","mallard-tag:rock"]}'; close $kf;
%rows = ('mallard-tag:late night' => $dg->([10, 11]), 'mallard-tag:rock' => 'stale');
$V->can('init')->(undef);
ok('a look every minute from the start', @timers == 1 && $timers[0]{at} - Time::HiRes::time() > 59 && $timers[0]{at} - Time::HiRes::time() <= 60.5);   # Time::HiRes both sides: Perl's time() can lag it (item 251)
$scanning = 1; @did = (); fire();
ok('never while Lyrion scans; looked at again later', !@did && @timers == 1 && $timers[0]{at} - time() > 200);
$scanning = 0; @did = (); fire();
ok('the look does no work itself: it is queued, a step soon', !@did && grep { $_->{code} == $step && $_->{at} - Time::HiRes::time() < 0.1 } @timers);
steps();
ok('the first look: the view left from before taken away, each view registered, only the one holding other tracks filled (' . join('; ', @did) . ')',
	join('; ', @did) eq 'drop mallard-tag:old; register mallard-tag:late night; register mallard-tag:rock; rebuild mallard-tag:rock; register mallard-bookmark:bm_1'
	&& $libs{'mallard-tag:rock'}{name} eq 'Tag: Rock' && $libs{'mallard-tag:rock'}{sql} =~ /IN \(10,11,20,21\)/);
ok('and Lyrion\'s kept counts are cleared once', $wiped == 1);
ok('and which views are ours is kept for the next restart', do { open(my $f, '<', "$dir/mallard-views.json"); local $/; <$f> } =~ /^\{"ids":\["mallard-bookmark:bm_1","mallard-tag:late night","mallard-tag:rock"\]\}$/);
@did = (); look();
ok('nothing changed: nothing done, nothing cleared', !@did && $wiped == 1);

$docs{tags} = [{ albums => [ @$tags[0, 1], { key => $key->('Kid A', 'Radiohead'), tags => ['Rock'] } ] }, 4];
@did = (); look();
ok('a tag changed: that view changed WHERE IT IS and filled, never taken away and given again (' . join('; ', @did) . ')',
	join('; ', @did) eq 'rebuild mallard-tag:rock' && $libs{'mallard-tag:rock'}{sql} =~ /IN \(10,11,20,21,30\)/);

$docs{bookmarks} = [{ bookmarks => [ $bms->[1] ] }, 6];
@did = (); look();
ok('a bookmark gone (or its Focus cleared): its view taken away, players back on the whole library',
	join('; ', @did) eq 'unregister mallard-bookmark:bm_1' && !$libs{'mallard-bookmark:bm_1'} && $wiped == 3);

$sub->(); $tracksOf = { %$tracksOf, 20 => [201] };
@did = (); look();
ok('a scan done: nothing until the index is built from it', !@did);
$ix = { %$ix, builtAt => int(Time::HiRes::time() * 1000) + 1000 };
@did = (); look();
ok('then only the views whose tracks moved are filled again (' . join('; ', @did) . ')', join('; ', @did) eq 'rebuild mallard-tag:rock');
@did = (); look();
ok('once', !@did);

$files = [{ key => $key->('In Rainbows', 'Radiohead'), tags => ['Weird Fishes'], file => ['Weird Fishes'] }];
@did = (); look();
ok('a tag read from the files is a view too (' . join('; ', @did) . ')',
	join('; ', @did) eq 'register mallard-tag:weird fishes' && $libs{'mallard-tag:weird fishes'}{sql} =~ /IN \(40\)$/);

# thousands of tags (4,142 froze a Lyrion for 65 s, all in one go): the work in steps, Lyrion served between them
$files = [{ key => $key->('In Rainbows', 'Radiohead'), tags => [ map { sprintf('Fake %04d', $_) } 1 .. 200 ] }];
@did = (); fire();
my @per;
while (my @t = grep { $_->{code} == $step } @timers) {
	ok('each step comes a moment after the last, never at once', $t[0]{at} - Time::HiRes::time() > 0.1) if @per == 1;
	@timers = grep { $_->{code} != $step } @timers; my $n = @did; $_->{code}->() for @t; push @per, @did - $n;
}
ok('200 views made over ' . (0 + @per) . ' steps, ' . join('/', @per) . ' a step', (@per >= 4 && !(grep { $_ > 20 } @per) && (grep { /^register mallard-tag:fake/ } @did) == 200));

# inside Lyrion's own work (a fill's progress handler runs its loop): our timers that fall due there wait for it
$docs{tags} = [{ albums => [ @$tags[0, 1], { key => $key->('Kid A', 'Radiohead'), tags => ['Rock'] } ] }, 7];
$files = undef; $tracksOf = { %$tracksOf, 30 => [301] };
@did = (); fire();
push @timers, { at => Time::HiRes::time() - 1, code => $look };   # the minute's look falls due during the fill
steps();
my @after = grep { $_->{code} == $look } @timers;
ok('a look that falls due inside a fill does nothing there and comes back later (' . join('; ', grep { !/fake/ } @did) . ')',
	((grep { /^rebuild mallard-tag:rock$/ } @did) == 1 && !(grep { /^register/ } @did) && @after >= 1));
ok('and the work was done once (no second sync inside the first): ' . scalar(@did) . ' things', (grep { /^unregister mallard-tag:fake/ } @did) == 200 && @did == 201);

# inside LYRION'S own work (an albums query's fetch loop runs main::idleStreams too): a step or a look due there waits
$files = [{ key => $key->('In Rainbows', 'Radiohead'), tags => ['Inside'] }];
@timers = (); @did = ();
push @timers, { at => Time::HiRes::time() - 1, code => $look };
main::idleStreams();
ok('a look due inside Lyrion\'s own work starts nothing there, and comes back in a few seconds',
	!@did && !(grep { $_->{code} == $step } @timers) && (grep { $_->{code} == $look && $_->{at} - Time::HiRes::time() > 2 } @timers));
@timers = (); $look->();
$_->{at} = Time::HiRes::time() - 1 for grep { $_->{code} == $step } @timers;
main::idleStreams();
ok('a step due inside it does no work there, and comes back', !@did && (grep { $_->{code} == $step && $_->{at} > Time::HiRes::time() } @timers));
steps();
ok('and does it after', join('; ', @did) eq 'register mallard-tag:inside');

# a scan starting part-way: the work given up, done again after it
$files = [{ key => $key->('In Rainbows', 'Radiohead'), tags => [ map { sprintf('Late %04d', $_) } 1 .. 100 ] }];
@timers = (); @did = (); $look->();
my @t1 = grep { $_->{code} == $step } @timers; @timers = grep { $_->{code} != $step } @timers; $_->{code}->() for @t1;
my $first = grep { /^register/ } @did; $scanning = 1; steps();
ok("a scan begun part-way ($first done): no more of the work while it runs", (grep { /^register/ } @did) == $first && $first < 100);
$scanning = 0; @timers = (); @did = (); $look->(); steps();
ok('and the rest done after it', (grep { /^register mallard-tag:late \d/ } @did) == 100 - $first);

print "\n$pass/" . ($pass + $fail) . " passed\n";
exit($fail ? 1 : 0);
