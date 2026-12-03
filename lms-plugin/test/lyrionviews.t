#!/usr/bin/perl
# Tags and bookmarks in Lyrion itself (item 154; LyrionViews.pm): each tag a library view "Tag: <name>" of its albums'
# tracks (every copy, every disc of a merged set), each bookmark with a Focus a view "Bookmark: <name>" of what it
# matches; brought up to date a minute after a change and after every scan; never while Lyrion scans.
use strict;
use warnings;
use FindBin;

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

# ---- Lyrion's side, on stand-ins ----------------------------------------------------------------------------------
my (%libs, @did, @timers, $scanning, %docs, $sub, $wiped, $files);
{ no warnings qw(once redefine);
	*Slim::Music::VirtualLibraries::registerLibrary = sub { my $a = $_[1]; $libs{ $a->{id} } = $a; push @did, "register $a->{id}"; 1 };
	*Slim::Music::VirtualLibraries::unregisterLibrary = sub { push @did, "unregister $_[1]" . ($_[2] ? ' keep' : ''); delete $libs{ $_[1] } };
	*Slim::Music::VirtualLibraries::rebuild = sub { push @did, "rebuild $_[1]" };
	*Slim::Music::VirtualLibraries::getRealId = sub { $libs{ $_[1] } ? 'x' : undef };
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Control::Queries::wipeCaches = sub { $wiped++ };
	*Slim::Utils::Timers::setTimer = sub { push @timers, { at => $_[1], code => $_[2] } };
	*Slim::Utils::Timers::killTimers = sub { my $code = $_[1]; @timers = grep { $_->{code} != $code } @timers };
	*Slim::Control::Request::subscribe = sub { $sub = $_[0] };
	*Plugins::MallardHelper::Index::current = sub { $ix };
	*Plugins::MallardHelper::Index::ready = sub { $_[0]->($ix) };
	*Plugins::MallardHelper::Store::view = sub { @{ $docs{ $_[0] } || [undef, 0] } };
	*Plugins::MallardHelper::ApiTags::tagsFor = sub { sub { [] } };
	# the tags as read (item 157): the stored document with the files' rows laid in, and its revision with theirs
	*Plugins::MallardHelper::ApiTags::view = sub { my ($d, $r) = @{ $docs{tags} }; ({ albums => [ @{ $d->{albums} }, @{ $files || [] } ] }, $r) };
	*Plugins::MallardHelper::ApiTags::revision = sub { $docs{tags}[1] . '.' . ($files ? 0 + @$files : 0) };
	*Plugins::MallardHelper::ApiLabels::labelName = sub { $_[0] };
	*Plugins::MallardHelper::Views::libraryView = sub { $viewOf->($_[1]) };
}
sub fire { my @t = @timers; @timers = (); $_->{code}->() for @t }
%docs = (tags => [{ albums => $tags }, 3], bookmarks => [{ bookmarks => $bms }, 5]);

$V->can('init')->(undef);
ok('a look every minute from the start', @timers == 1 && $timers[0]{at} - time() > 50 && $timers[0]{at} - time() <= 61);
$scanning = 1; @did = (); fire();
ok('never while Lyrion scans; looked at again later', !@did && @timers == 1 && $timers[0]{at} - time() > 200);
$scanning = 0; fire();
ok('the first look makes each view (' . join('; ', @did) . ')',
	(grep { /^register/ } @did) == 3 && $libs{'mallard-tag:rock'}{name} eq 'Tag: Rock' && $libs{'mallard-tag:rock'}{sql} =~ /IN \(10,11,20,21\)/);
ok('and rebuilds them (rows left from before Lyrion restarted would be stale)', (grep { /^rebuild/ } @did) == 3);
ok('and Lyrion\'s kept counts are cleared', $wiped == 1);
@did = (); fire();
ok('nothing changed: nothing done, nothing cleared', !@did && $wiped == 1);

$docs{tags} = [{ albums => [ @$tags[0, 1], { key => $key->('Kid A', 'Radiohead'), tags => ['Rock'] } ] }, 4];
@did = (); fire();
ok('a tag changed: only that view made again (' . join('; ', @did) . ')',
	join('; ', @did) eq 'unregister mallard-tag:rock keep; register mallard-tag:rock' && $libs{'mallard-tag:rock'}{sql} =~ /IN \(10,11,20,21,30\)/);

$docs{bookmarks} = [{ bookmarks => [ $bms->[1] ] }, 6];
@did = (); fire();
ok('a bookmark gone (or its Focus cleared): its view taken away, players back on the whole library',
	join('; ', @did) eq 'unregister mallard-bookmark:bm_1' && !$libs{'mallard-bookmark:bm_1'} && $wiped == 3);

$sub->(); $ix = { %$ix, builtAt => 2 };
@did = (); fire();
ok('after a scan every view is filled again (' . join('; ', @did) . ')', join('; ', sort @did) eq 'rebuild mallard-tag:late night; rebuild mallard-tag:rock');
@did = (); fire();
ok('once', !@did);

$files = [{ key => $key->('In Rainbows', 'Radiohead'), tags => ['Weird Fishes'], file => ['Weird Fishes'] }];
@did = (); fire();
ok('a tag read from the files is a view too (' . join('; ', @did) . ')',
	join('; ', @did) eq 'register mallard-tag:weird fishes' && $libs{'mallard-tag:weird fishes'}{sql} =~ /IN \(40\)$/);

print "\n$pass/" . ($pass + $fail) . " passed\n";
exit($fail ? 1 : 0);
