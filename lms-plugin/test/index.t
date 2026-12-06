#!/usr/bin/perl
# The plugin's index build and the writes made while it runs (item 226; Index.pm ready/build/_finish):
#   - a write made while a build runs is answered by a build started after it, never by the one already running (that
#     one read Lyrion's rows before the write);
#   - a row that can't be read ends the build as a failure: every waiter answered, never "building" for good.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@timers, @albums, $rev, $die, $reads);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	# Lyrion's and the plugin's other modules: stand-ins (the index's own logic is what is tested)
	$INC{$_} = 1 for qw(Slim/Control/Request.pm Slim/Utils/Timers.pm Plugins/MallardHelper/Perf.pm Plugins/MallardHelper/DiscSets.pm
		Plugins/MallardHelper/Search.pm Plugins/MallardHelper/Rows.pm Plugins/MallardHelper/Layers.pm Plugins/MallardHelper/Albums.pm
		Plugins/MallardHelper/Library.pm Plugins/MallardHelper/Store.pm);
}
package Req { sub getResult { $_[0]{ $_[1] } } }
package main;
{ no warnings 'once';
	*Slim::Control::Request::subscribe = sub {};
	*Slim::Control::Request::executeRequest = sub {
		my $c = $_[1];
		return bless({ count => 0 + @albums }, 'Req') if $c->[0] eq 'albums' && $c->[2] == 1;
		$reads++;
		return bless({ albums_loop => [ @albums[ $c->[1] .. ($c->[1] + $c->[2] - 1 < $#albums ? $c->[1] + $c->[2] - 1 : $#albums) ] ] }, 'Req');
	};
	*Slim::Music::Import::lastScanTime = sub { 1 };
	*Slim::Utils::Timers::setTimer = sub { push @timers, $_[2] };
	*Slim::Utils::Timers::killTimers = sub {};
	*Plugins::MallardHelper::Perf::job = sub {};
	*Plugins::MallardHelper::DiscSets::discSets = sub { [] };
	*Plugins::MallardHelper::Search::makeIndex = sub { {} };
	*Plugins::MallardHelper::Search::loadRecords = sub { my ($ix, $rows) = @_; $ix->{records} = $rows; $ix };
	*Plugins::MallardHelper::Rows::albumRecord = sub { die "a row Lyrion sent badly\n" if $die && $_[0]{title} eq $die; +{ %{ $_[0] } } };
	*Plugins::MallardHelper::Rows::stampFacts = sub {};
	*Plugins::MallardHelper::Layers::applyMerges = sub { [ $_[0], [] ] };
	*Plugins::MallardHelper::Layers::applyVersions = sub {};
	*Plugins::MallardHelper::Albums::applyEdit = sub {};
	*Plugins::MallardHelper::Library::facts = sub { {} };
	*Plugins::MallardHelper::Store::revs = sub { { 'album-edits' => $rev } };
	*Plugins::MallardHelper::Store::doc = sub { (undef, 0) };
	*Plugins::MallardHelper::Store::mirrored = sub { 0 };
	*Plugins::MallardHelper::ArtStore::storedFor = sub { undef };
	*Plugins::MallardHelper::ArtStore::sweep = sub {};
	*Plugins::MallardHelper::LabelScan::start = sub {};
	*Plugins::MallardHelper::ReleaseDates::stampFromStore = sub {};
	*Plugins::MallardHelper::ReleaseDates::start = sub {};
}
require Plugins::MallardHelper::Index;
my @errors;
package L { sub info {} sub warn {} sub error { push @errors, $_[1] } }
Plugins::MallardHelper::Index::init(bless {}, "L");
my $I = 'Plugins::MallardHelper::Index';
sub run { while (my $t = shift @timers) { eval { $t->() } } }   # the build's steps, one after another (Lyrion's timers run each in an eval)
sub titles { my $ix = shift; join ',', map { $_->{title} } @{ ($ix && $ix->{records}) || [] } }

# 2,500 albums: three pages, a step between each
@albums = map { { id => $_, title => "A$_" } } 1 .. 2500;
$rev = 1;
my $first;
$I->can('ready')->(sub { $first = shift });
run();
ok('the first build: every album', $first && @{ $first->{records} } == 2500 && !$I->can('building')->());

# a write while a build runs: the build already running read the old rows
$rev = 2; $I->can('rebuild')->();               # a reindex: a build starts, its first page read
ok('a build runs', $I->can('building')->());
$albums[0] = { id => 1, title => 'NEW' };       # the library changes, on a page already read...
$rev = 3; $I->can('invalidate')->();             # ...and a write here says so (ApiWrites _rebuilt)
my ($seen, $calls) = (undef, 0);
$I->can('ready')->(sub { $seen = shift; $calls++ });
run();
ok('the writer is answered once', $calls == 1);
ok('…by a build started after the write: it holds the new album', titles($seen) =~ /NEW/);
ok('…and nothing builds after it', !$I->can('building')->() && !@timers);

# one waiting from before the write is answered by the running build, at once
$rev = 4; $I->can('rebuild')->();
my ($early, $late);
$I->can('ready')->(sub { $early = shift });     # waits for this build (asked for before the next write)
$rev = 5; $I->can('invalidate')->();
$I->can('ready')->(sub { $late = shift });
while (my $s = shift @timers) { eval { $s->() }; last if $early }   # one step at a time, until the running build ends
ok('one who asked before the write: answered by the build that was running', $early && !$late);
run();
ok('…the writer by the next', $late && $late != $early);

# a row that can't be read: the build fails, everyone answered, and the next one works
$die = 'A7';
$rev = 6; $I->can('invalidate')->();
my ($a1, $a2, $n) = (0, 0, 0);
eval { $I->can('ready')->(sub { $a1++ }) };       # (the build's first step runs at once: a route's eval in Lyrion)
eval { $I->can('ready')->(sub { $a2++ }) };
run();
ok('a row that can\'t be read: every waiter answered', $a1 == 1 && $a2 == 1);
ok('…and not "building" for good, the failure logged', !$I->can('building')->() && "@errors" =~ /a row Lyrion sent badly/);
$die = undef;
$rev = 7; $I->can('invalidate')->();
my $again;
$I->can('ready')->(sub { $again = shift });
run();
ok('…the next build works', $again && @{ $again->{records} } == 2500);

# THE ROWS KEPT ON DISK (item 243): a restart answers the first ask from them at once
use File::Temp qw(tempdir);
my $dir = tempdir(CLEANUP => 1);
{ no warnings 'once'; *Slim::Utils::Prefs::preferences = sub { bless {}, 'Prefs' }; }
package Prefs { sub get { $dir } }
package main;
my $restart = sub { no warnings 'redefine'; do "$FindBin::Bin/../MallardHelper/Index.pm" or die "reload: $@" };
$rev = 8; $I->can('invalidate')->();
$I->can('ready')->(sub {});
run();
ok('a build keeps its rows in Lyrion\'s cache folder', -s "$dir/mallard-index-rows.json");

my $sweeps = 0;
{ no warnings 'redefine'; *Plugins::MallardHelper::ArtStore::sweep = sub { $sweeps++ }; }
$restart->();
($reads, $seen) = (0, undef);
$I->can('ready')->(sub { $seen = shift });
ok('an index from disk starts nothing in the background (covers, labels, dates wait for Lyrion\'s rows)', !$sweeps);
ok('after a restart: answered at once, before any page of Lyrion\'s is read', $seen && @{ $seen->{records} } == 2500 && !$reads);
ok('…and nothing builds (Lyrion\'s library hasn\'t moved)', !$I->can('building')->());

push @albums, { id => 2501, title => 'ADDED' };   # added while Lyrion was off
$restart->();
($reads, $seen) = (0, undef);
$I->can('ready')->(sub { $seen = shift });
ok('the library moved meanwhile: still answered at once, from the rows kept', $seen && @{ $seen->{records} } == 2500);
ok('…while a build reads the new rows', $I->can('building')->());
run();
my $now;
$I->can('ready')->(sub { $now = shift });
ok('…then the new index: the album added is there', titles($now) =~ /ADDED/ && @{ $now->{records} } == 2501);

open(my $bad, '>', "$dir/mallard-index-rows.json"); print $bad '{"format":1,"rows":[{"tit'; close $bad;   # cut short
$restart->();
($reads, $seen) = (0, undef);
$I->can('ready')->(sub { $seen = shift });
ok('a file that can\'t be read: not used, the ask waits for a build', !$seen && $I->can('building')->());
run();
ok('…which answers it', $seen && @{ $seen->{records} } == 2501);

# THE HELPER PROGRAM (item 241): the rows read off Lyrion's thread; here they are only laid on and swapped in
my @jobs;
{ no warnings 'redefine'; *Plugins::MallardHelper::IndexJob::start = sub { push @jobs, [@_]; 1 }; }
push @albums, { id => 2502, title => 'HELPED' };
($reads, $seen) = (0, undef);
$rev = 9; $I->can('invalidate')->();
$I->can('ready')->(sub { $seen = shift });
ok('a build asks the helper program, with what Lyrion\'s library is (' . ($jobs[0][0] // '') . ')', @jobs == 1 && $jobs[0][0] eq '1|2502' && $I->can('building')->() && !$seen && !$reads);
my $hfile = "$dir/mallard-index-helper.json";
open(my $hf, '>', $hfile); binmode $hf; print $hf Plugins::MallardHelper::IndexDisk::encode([ map { +{ %$_ } } @albums ], {}, '1|2502'); close $hf;
my ($hrows, $hfacts) = Plugins::MallardHelper::IndexDisk::read($hfile);
$jobs[0][2]->(0.5);
ok('…its progress is the build\'s', $I->can('progress')->() == 0.5);
$jobs[0][1]->($hrows, $hfacts, $hfile);
ok('its rows laid on: the waiter answered, no page of Lyrion\'s read on its thread', $seen && titles($seen) =~ /HELPED/ && @{ $seen->{records} } == 2502 && !$reads && !$I->can('building')->());
ok('…its file is the one kept on disk (item 243)', !-e $hfile && (Plugins::MallardHelper::IndexDisk::read())[2] eq '1|2502');
($reads, $seen) = (0, undef);
$rev = 10; $I->can('invalidate')->();
$I->can('ready')->(sub { $seen = shift });
$jobs[1][1]->();   # the program failed
run();
ok('the program failed: the rows read on Lyrion\'s thread, as before', @jobs == 2 && $seen && @{ $seen->{records} } == 2502 && $reads == 3);
{ no warnings 'redefine'; *Plugins::MallardHelper::IndexJob::start = sub { 0 }; }
($reads, $seen) = (0, undef);
$rev = 11; $I->can('invalidate')->();
$I->can('ready')->(sub { $seen = shift });
run();
ok('…and where it can\'t run at all', $seen && $reads == 3);

print "\n$pass/" . ($pass + $fail) . " index tests passed.\n";
exit($fail ? 1 : 0);
