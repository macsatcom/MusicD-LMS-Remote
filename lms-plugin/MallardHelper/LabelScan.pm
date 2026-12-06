package Plugins::MallardHelper::LabelScan;

# FINDING RECORD LABELS, IN THE PLUGIN (bug-list item 70, Step 5; owner, 1 Dec: from Lyrion first, then MusicBrainz, then
# iTunes — no accounts, no keys; Music & Artist Information has none). For each of the library's albums with no label yet
# (neither the owner's override nor one found), one at a time:
#   1. Lyrion's own album info, for an album it holds from Qobuz: the Qobuz plugin's "Music Label: …" (asked again once
#      2.5 s later: the plugin fetches the album on the first ask), 1.5 s between albums;
#   2. MusicBrainz: the album's own release (its MusicBrainz id, LMS tag M) with its labels, else a release search — through
#      the one rate gate (MusicBrainz.pm);
#   3. iTunes's album search, half a second apart; a refusal (429/403) leaves iTunes out for the rest of the scan.
# What is found is saved as it comes (labels-cache, the server's own shape and name: what a server found, the plugin reads,
# and what the plugin finds, a server takes in); an album every source missed is left for 30 days (labels-tried: the server
# asks its web sources again every scan). It runs only while Labels is on in Settings and NO server mirrors the store — then
# the server owns labels-cache and finds them itself — and stops while Lyrion scans its library. A full scan at most every
# 12 hours (after a library rebuild, on an hourly check), sooner on Rescan; a log of each in <prefs>/plugin/.

use strict;
use Plugins::MallardHelper::Nested;
use utf8;
use File::Spec::Functions qw(catfile);
use Time::HiRes ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::ById;
use Plugins::MallardHelper::Gate;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::LabelSources;
use Plugins::MallardHelper::Labels;
use Plugins::MallardHelper::MusicBrainz;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Web;

use constant RESCAN => 12 * 60 * 60;
use constant TRIED => 30 * 24 * 60 * 60;
use constant LMS_GAP => 1.5;
use constant LMS_RETRY => 2.5;
use constant SAVE_EVERY => 10;
our $ITUNES_BASE = $ENV{MDR_ITUNES_BASE} || 'https://itunes.apple.com';
my $itunes = Plugins::MallardHelper::Gate->new(0.5);
my $lms = Plugins::MallardHelper::Gate->new(LMS_GAP);
my ($log, $scanning, $progress, $builtAt, $timer, $started) = (undef, 0, 0, undef, 0, 0);

sub init { $log = shift; Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 3600, \&_hourly) }
sub _hourly { return if Plugins::MallardHelper::Nested::later(\&_hourly); Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 3600, \&_hourly); maybe() }

sub _enabled { my ($s) = Plugins::MallardHelper::Store::doc('settings'); Plugins::MallardHelper::Settings::enabled($s, 'labels') }
sub _can { _enabled() && !Plugins::MallardHelper::Store::mirrored() }
sub _lyrionScanning { eval { Slim::Music::Import->stillScanning() } ? 1 : 0 }

sub builtAt { return $builtAt if defined $builtAt; my ($d) = Plugins::MallardHelper::Store::doc('labels-scan'); $builtAt = ref $d eq 'HASH' && $d->{builtAt} ? 0 + $d->{builtAt} : 0 }
sub status { { scanning => ($scanning ? \1 : \0), progress => 0 + $progress, builtAt => 0 + builtAt() } }

# The scan log, as the server keeps its own: a line per step, trimmed to the new line past 100 KB.
sub logFile { catfile(Slim::Utils::Prefs::dir(), 'plugin', 'mallard-labels-scan.log') }
sub note {
	my $line = shift;
	my $f = logFile();
	my $mode = -s $f && -s $f >= 100 * 1024 ? '>' : '>>';
	if (open(my $fh, "$mode:encoding(UTF-8)", $f)) { my @t = gmtime; printf $fh "%04d-%02d-%02dT%02d:%02d:%02dZ %s\n", $t[5] + 1900, $t[4] + 1, @t[3, 2, 1, 0], $line; close $fh }
	$log->info("mallard $line") if $log;
}

# A scan when one is due: none yet, or the last over 12 hours ago (after a library rebuild, and every hour).
sub maybe { return unless _can(); return if $scanning; my $b = builtAt(); start() if !$b || time() * 1000 - $b >= RESCAN * 1000 }

# Rescan: a scan now ([force]: the labels found and the albums tried forgotten first). '' when started, else why not.
sub rescan {
	my $force = shift;
	return 'scan already running' if $scanning;
	if ($force) {
		for my $doc (qw(labels-cache labels-tried)) { my (undef, $rev) = Plugins::MallardHelper::Store::doc($doc); Plugins::MallardHelper::Store::put($doc, $doc eq 'labels-cache' ? { entries => [] } : {}, $rev) }
		note('[labels] FORCE rescan requested — the labels found and the albums tried are forgotten');
	}
	else { note('[labels] manual rescan requested') }
	start();
	return '';
}

# The labels found so far (key → label), and the albums every source missed (key → when, ms).
sub _found { my ($d) = Plugins::MallardHelper::Store::doc('labels-cache'); my %n = map { ($_->{key} => $_->{label}) } grep { ref $_ eq 'HASH' && $_->{key} } @{ ref $d eq 'HASH' && ref $d->{entries} eq 'ARRAY' ? $d->{entries} : [] }; \%n }
sub _tried { my ($d) = Plugins::MallardHelper::Store::doc('labels-tried'); ref $d eq 'HASH' ? { %$d } : {} }

# [new] (key → label) and [tried] kept: added over what the store holds now, never in place of it.
sub _save {
	my ($new, $tried) = @_;
	for (1 .. 3) {
		my ($d, $rev) = Plugins::MallardHelper::Store::doc('labels-cache');
		my @e = grep { ref $_ eq 'HASH' && $_->{key} } @{ ref $d eq 'HASH' && ref $d->{entries} eq 'ARRAY' ? $d->{entries} : [] };
		my %has = map { ($_->{key} => 1) } @e;
		push @e, map { +{ key => $_, label => $new->{$_} } } grep { !$has{$_} } sort keys %$new;
		last if defined Plugins::MallardHelper::Store::put('labels-cache', { %{ ref $d eq 'HASH' ? $d : {} }, entries => \@e }, $rev);
	}
	_saveTried($tried) if $tried;
}

# The albums this scan tried, ADDED to what the store holds now (item 232): the scan's copy was read when it began,
# minutes ago, and put back whole it wrote over whatever came meanwhile (a restore, a server's copy). Older than TRIED: let go.
sub _saveTried {
	my $tried = shift;
	my $old = time() * 1000 - TRIED * 1000;
	for (1 .. 3) {
		my ($d, $rev) = Plugins::MallardHelper::Store::doc('labels-tried');
		my %m = (ref $d eq 'HASH' ? %$d : ());
		for (keys %$tried) { $m{$_} = $tried->{$_} if !defined $m{$_} || $tried->{$_} > $m{$_} }
		delete $m{$_} for grep { !($m{$_} > $old) } keys %m;
		return if defined Plugins::MallardHelper::Store::put('labels-tried', \%m, $rev);
	}
}

sub start {
	return unless _can() && !$scanning;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift or return;
		return if $scanning || !_can();
		my $src = Plugins::MallardHelper::ApiLabels::sources();
		my $now = time() * 1000;
		my $tried = _tried();
		delete $tried->{$_} for grep { !($tried->{$_} > $now - TRIED * 1000) } keys %$tried;
		my @all = @{ $ix->{shown} || $ix->{records} };
		my @todo = grep { my $k = Plugins::MallardHelper::Labels::albumKey($_->{title}, $_->{subtitle}); !exists $src->{overrides}{$k} && !exists $src->{names}{$k} && !$tried->{$k} } @all;
		unless (@todo) { note('[labels] scan: all albums already cached'); return _finish(0, {}, $tried) }
		$scanning = 1; $progress = 0; $started = Time::HiRes::time();
		note('[labels] scan started: ' . (0 + @todo) . ' albums to look up (' . (@all - @todo) . ' already cached or tried)');
		my %new;
		my ($found, $done, $itunesOff) = (0, 0, 0);
		my $next; $next = sub {
			my $al = shift @todo;
			my $stop = !$al ? undef : !_can() ? 'Labels was switched off, or a server now finds them' : _lyrionScanning() ? 'Lyrion is scanning its library' : undef;
			if (!$al || $stop) { undef $next; note("[labels] scan stopped: $stop; the rest wait for the next scan") if $stop; return _finish($found, \%new, $tried) }
			my $key = Plugins::MallardHelper::Labels::albumKey($al->{title}, $al->{subtitle});
			lookup($al, \$itunesOff, sub {
				my ($label, $from) = @_;
				if (defined $label && length $label && !Plugins::MallardHelper::Labels::isLikelyNotALabel($label)) {
					$new{$key} = $label; $found++;
					_save(\%new) if $found % SAVE_EVERY == 0;   # the lists fill while it runs
				}
				else { $tried->{$key} = int(time() * 1000) }
				$progress = ++$done / ($done + @todo);
				$next->();
			});
		};
		$next->();
	});
}

sub _finish {
	my ($found, $new, $tried) = @_;
	_save($new, $tried);
	$builtAt = int(time() * 1000);
	my (undef, $rev) = Plugins::MallardHelper::Store::doc('labels-scan');
	Plugins::MallardHelper::Store::put('labels-scan', { builtAt => $builtAt }, $rev);
	note("[labels] scan complete: $found labels found") if $scanning;
	Plugins::MallardHelper::Perf::job('Label scan', Time::HiRes::time() - $started, "$found found") if $scanning;
	$scanning = 0;
}

# One album's label from the sources in order, to [cb]: ($label, $source) or ().
sub lookup {
	my ($al, $itunesOff, $cb) = @_;
	my ($title, $artist) = ($al->{title} // '', $al->{subtitle} // '');   # its shown name, as the server's scan asks
	my @steps = (
		sub { my $then = shift; my $qid = Plugins::MallardHelper::Search::qobuzIdFromExtid($al->{extid});
			return $then->() unless $qid && defined $al->{id};
			# the Qobuz plugin's own album first (item 242); Lyrion's album info only when Qobuz can't be asked
			$lms->slot(sub { Plugins::MallardHelper::ById::qobuzLabel($qid, sub {
				my $label = shift;
				return $then->(length $label ? $label : undef) if defined $label;
				_lyrion($al->{id}, 0, $then);
			}) }) },
		sub { my $then = shift; return $then->() unless Plugins::MallardHelper::JS::truthy($al->{mbid});
			(my $base = $Plugins::MallardHelper::MusicBrainz::ARTIST_BASE) =~ s{/artist\z}{/release};
			Plugins::MallardHelper::MusicBrainz::get("$base/" . Plugins::MallardHelper::JS::encodeURIComponent($al->{mbid}) . '?inc=labels&fmt=json', sub { $then->(Plugins::MallardHelper::LabelSources::mbReleaseLabel(shift)) }) },
		sub { my $then = shift;
			(my $base = $Plugins::MallardHelper::MusicBrainz::ARTIST_BASE) =~ s{/artist\z}{/release};
			my $q = 'release:"' . Plugins::MallardHelper::LabelSources::mbQuote($title) . '"' . (length $artist ? ' AND artist:"' . Plugins::MallardHelper::LabelSources::mbQuote($artist) . '"' : '');
			Plugins::MallardHelper::MusicBrainz::get("$base/?query=" . Plugins::MallardHelper::JS::encodeURIComponent($q) . '&fmt=json&limit=5', sub { my $hit = Plugins::MallardHelper::LabelSources::mbSearchLabel(shift); $then->($hit ? $hit->{label} : undef) }) },
		sub { my $then = shift; return $then->() if $$itunesOff;
			my $term = join ' ', grep { length } $title, $artist;
			$itunes->slot(sub { Plugins::MallardHelper::Web::getJson("$ITUNES_BASE/search?term=" . Plugins::MallardHelper::JS::encodeURIComponent($term) . '&entity=album&media=music&limit=5',
				{ 'User-Agent' => $Plugins::MallardHelper::MusicBrainz::UA }, 10, sub {
					my ($json, $error) = @_;
					if (!$json && ($error // '') =~ /\b(?:429|403)\b/) { $$itunesOff = 1; note('[labels] iTunes refused (' . $error . '): left out for the rest of this scan') }
					$then->($json ? Plugins::MallardHelper::LabelSources::itunesLabel($json, $title, $artist) : undef);
				}) }) },
	);
	my @names = qw(lyrion musicbrainz musicbrainz itunes);
	my $next; $next = sub {
		my $step = shift @steps or do { undef $next; return $cb->() };
		my $name = shift @names;
		$step->(sub { my $label = shift; if (defined $label && length $label && !Plugins::MallardHelper::Labels::isLikelyNotALabel($label)) { undef $next; return $cb->($label, $name) } $next->() });
	};
	$next->();
}

# Lyrion's album info for album [id]: a label line on it, else inside its Qobuz section (asked again once, 2.5 s later).
sub _lyrion {
	my ($id, $attempt, $cb) = @_;
	my @base = ('albuminfo', 'items', 0, 100, "album_id:$id");
	Plugins::MallardHelper::Ask::ask(undef, [@base], sub {
		my $top = Plugins::MallardHelper::LabelSources::rowsOf(shift);
		my $direct = Plugins::MallardHelper::LabelSources::labelIn($top);
		return $cb->($direct) if defined $direct;
		my $sec = Plugins::MallardHelper::LabelSources::qobuzSection($top);
		return $cb->() unless defined $sec;   # no Qobuz section: nothing to wait for
		Plugins::MallardHelper::Ask::ask(undef, [@base, "item_id:$sec"], sub {
			my $label = Plugins::MallardHelper::LabelSources::labelIn(Plugins::MallardHelper::LabelSources::rowsOf(shift));
			return $cb->($label) if defined $label || $attempt;
			Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LMS_RETRY, sub { _lyrion($id, 1, $cb) });
		});
	});
}

1;
