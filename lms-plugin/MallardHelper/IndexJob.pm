package Plugins::MallardHelper::IndexJob;

# THE INDEX HELPER PROGRAM, STARTED AND WATCHED (bug-list item 241). Index.pm's build asks start(); this writes the job
# (Lyrion's database files, its collation, the words and prefs its albums rows depend on, and Lyrion's own @INC so the
# program loads the DBI, DBD::SQLite and JSON::XS Lyrion bundles), starts IndexHelper.pl with Lyrion's own perl ($^X, as
# Lyrion starts its scanner; Proc::Background, one quoted command line on Windows) and looks every half second, a timer
# at a time, whether it ended; then reads its rows (IndexDisk.pm) and hands them back. Wherever it can't run (no perl to
# start, not SQLite, the program failed or took too long) start() says 0 or the answer is empty, and Index.pm builds on
# Lyrion's thread as before; after a failure the program rests an hour.
#   start($lyrion, $done, $progress)   1 when started: [done]->($rows, $facts, $file) once read, [done]->() when it failed;
#                                      [progress]->(fraction) as it goes. [lyrion] what Lyrion's library is (kept with them)

use strict;
use File::Spec;
use File::Spec::Functions qw(catfile);
use File::Basename ();
use Time::HiRes;
use Slim::Utils::Timers;
use Plugins::MallardHelper::Nested;
use Plugins::MallardHelper::IndexDisk;

use constant LIMIT => 900;    # seconds the program may take
use constant REST  => 3600;   # after it failed: the build on Lyrion's thread for this long
use constant LOOK  => 0.5;

my $SCRIPT = catfile(File::Basename::dirname(File::Spec->rel2abs(__FILE__)), 'IndexHelper.pl');
my ($log, $proc, $failedAt) = (undef, undef, 0);

sub init { $log = shift }

sub _prefs { Slim::Utils::Prefs::preferences('server') }
sub _string { my $w = eval { Slim::Utils::Strings::string($_[0]) }; defined $w ? $w : $_[1] }

# The job's lines, or undef when the program can't run here.
sub job {
	my $lyrion = shift;
	return undef if $ENV{MALLARD_INDEX_INTHREAD};
	return undef unless $^X && $^X =~ /perl[^\/\\]*$/i && -f $SCRIPT;   # Lyrion's own perl (never a packed executable)
	my $prefs = eval { _prefs() } or return undef;
	return undef unless ($prefs->get('dbsource') // 'dbi:SQLite') =~ /^dbi:SQLite/i;
	my ($cache, $libdir) = ($prefs->get('cachedir'), $prefs->get('librarycachedir'));
	$libdir ||= $cache;
	return undef unless $cache && $libdir;
	my $db = catfile($libdir, 'library.db');
	return undef unless -f $db;
	my $helper = eval { Slim::Utils::OSDetect->getOS()->sqlHelperClass() };
	my $persist = $helper ? eval { $helper->dbFile('persist.db', 'persistent') } : undef;
	my $collate = $helper ? eval { $helper->collate() } : undef;
	my $icu = eval { Slim::Utils::OSDetect::dirsFor('strings') };
	my %job = (db => $db, persist => $persist, out => catfile($cache, 'mallard-index-helper.json'), collate => $collate,
		icu => $icu, groupdiscs => $prefs->get('groupdiscs') ? 1 : 0, ignoreReleaseTypes => $prefs->get('ignoreReleaseTypes') ? 1 : 0,
		disc => _string('DISC', 'Disc'), of => _string('OF', 'of'), kbps => _string('KBPS', 'kbps'), lyrion => $lyrion // '');
	my @lines = map { "inc\t$_" } grep { defined $_ && !ref $_ && !/[\t\r\n]/ } @INC;
	for my $k (sort keys %job) {
		next unless defined $job{$k};
		my $v = '' . $job{$k};
		utf8::encode($v) if utf8::is_utf8($v);
		next if $v =~ /[\t\r\n]/;
		push @lines, "$k\t$v";
	}
	return { out => $job{out}, file => catfile($cache, 'mallard-index-helper.job'), lines => \@lines };
}

sub start {
	my ($lyrion, $done, $progress) = @_;
	return 0 if $proc || ($failedAt && time() - $failedAt < REST);
	my $job = job($lyrion) or return 0;
	my $out = $job->{out};
	unlink $out, "$out.err", "$out.progress", "$out.tmp";
	open(my $fh, '>', $job->{file}) or return 0;
	binmode $fh;
	print $fh map { "$_\n" } @{ $job->{lines} };
	close $fh or return 0;
	my @args = ($^X, $SCRIPT, $job->{file});
	my $p = eval {
		require Proc::Background;
		$^O eq 'MSWin32' ? Proc::Background->new(join ' ', map { qq{"$_"} } @args) : Proc::Background->new(@args);
	};
	unless ($p) { _failed('the index helper program did not start: ' . ($@ || 'no process')); return 0 }
	$proc = $p;
	$log->info('mallard index: read by the helper program') if $log;
	my $started = time();
	my $look; $look = sub {
		return unless $proc && $proc == $p;
		return if Plugins::MallardHelper::Nested::later($look);
		if ($p->alive) {
			if (time() - $started > LIMIT) {
				eval { $p->die };
				undef $proc; undef $look;
				_failed('the index helper program took longer than ' . LIMIT . ' s');
				return $done->();
			}
			if (open(my $pf, '<', "$out.progress")) { my $v = <$pf>; close $pf; $progress->(0 + $v) if $progress && defined $v && $v =~ /^[0-9.]+$/ }
			return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, $look);
		}
		undef $proc; undef $look;
		my ($rows, $facts) = Plugins::MallardHelper::IndexDisk::read($out, 1);
		unlink $job->{file}, "$out.progress";
		if ($rows) { $failedAt = 0; return $done->($rows, $facts, $out) }
		my $why = '';
		if (open(my $ef, '<', "$out.err")) { local $/; $why = <$ef> // ''; close $ef; $why =~ s/\s+$//; }
		unlink "$out.err";
		_failed('the index helper program failed' . (length $why ? ": $why" : ' (no rows)'));
		$done->();
	};
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, $look);
	return 1;
}

sub _failed {
	my $why = shift;
	$failedAt = time();
	$log->warn("mallard index: $why; built on Lyrion's thread for now") if $log;
}

sub running { $proc ? 1 : 0 }

1;
