package Plugins::MallardHelper::SmartBuild;

# THE SMART PICKS BUILD, IN THE PLUGIN (bug-list item 70, Step 5): index.js buildSmartPicks and its helpers, over the
# ported parts — the seeds (SmartListen.pm, under the Tune), their MusicBrainz ids (one gate), ListenBrainz's similar
# artists (each seed cached 30 days, only when answered), the world chart as the hub set (no chart: no build), the
# candidates ranked, dealt and excluded (SmartAlgo.pm: the library, the hubs, "Not for me", shown recently), found on a
# service (SmartSources.pm, each artist's answer cached 7 days, a miss too), five adjacent picks and the stretch two
# steps out; written to the store's smart-picks (SmartStore.pm), Why kept in the cache. ONE gate (kick): the feature on,
# not building, the day not tried unless forced — and NO SERVER MIRRORING THE STORE (then the server builds; the plugin
# writes nothing it keeps). A rebuild asked for mid-build is done when it ends (smartAgain). The clock: every 10 minutes
# once the hour (smartPicksHour, 4 by default) is reached; no player or no library defers without marking the day.

use strict;
use Plugins::MallardHelper::Nested;
use utf8;
use File::Spec::Functions qw(catfile);
use JSON::XS ();
use POSIX ();
use Time::HiRes ();
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MusicBrainz;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Settings;
use Plugins::MallardHelper::SmartAlgo;
use Plugins::MallardHelper::SmartCache;
use Plugins::MallardHelper::SmartFetch;
use Plugins::MallardHelper::SmartListen;
use Plugins::MallardHelper::SmartSources;
use Plugins::MallardHelper::SmartStore;
use Plugins::MallardHelper::SmartTune;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Web;

our $LB_BASE = $ENV{MDR_LB_BASE} || 'https://labs.api.listenbrainz.org/similar-artists/json';
our $LB_STATS = $ENV{MDR_LB_STATS} || 'https://api.listenbrainz.org/1/stats/sitewide/artists';
use constant LB_ALGORITHM => 'session_based_days_9000_session_300_contribution_5_threshold_15_limit_50_skip_30';
use constant LB_BATCH => 10;
use constant HOUR_DEFAULT => 4;
my $json = JSON::XS->new->canonical;
my ($log, $building, $again, $tuned, $ticking) = (undef, 0, '', 0, 0);
my (%mbids, $cache, $saveDue);

sub _now { int(Time::HiRes::time() * 1000) }
sub _note { $log->info("mallard smart picks: " . shift) if $log }
sub _settings { my ($s) = Plugins::MallardHelper::Store::doc('settings'); ref $s eq 'HASH' ? $s : {} }
sub enabled { Plugins::MallardHelper::Settings::enabled(_settings(), 'smartPicks') }
sub hour { my $h = _settings()->{smartPicksHour}; my $c = $h; my $n = defined $c && !ref $c && "$c" =~ /^\s*([+-]?[0-9]+)/ ? 0 + $1 : undef; defined $n && $n >= 0 && $n <= 23 ? $n : HOUR_DEFAULT }   # parseInt
sub addTo { Plugins::MallardHelper::SmartSources::addToOf(_settings()) }
sub tune { Plugins::MallardHelper::SmartTune::load(_settings()->{smartPicksTune}) }
sub building { $building ? 1 : 0 }
sub dayKey { my @t = localtime(shift // time()); sprintf '%04d-%02d-%02d', $t[5] + 1900, $t[4] + 1, $t[3] }
sub _player { my ($c) = grep { $_ } Slim::Player::Client::clients(); $c ? $c->id : '' }

# --- the store's picks (a change only while no server mirrors it) ---
sub picksDoc { my ($d, $rev) = Plugins::MallardHelper::Store::doc('smart-picks'); (Plugins::MallardHelper::SmartStore::load($d), $rev) }
# [change] made to the picks document, kept: its answer (undef when a server mirrors, or a newer copy met three times).
sub changePicks {
	my $change = shift;
	return undef if Plugins::MallardHelper::Store::mirrored();
	for (1 .. 3) {
		my ($all, $rev) = picksDoc();
		my $r = $change->($all, _now());
		return $r if defined Plugins::MallardHelper::Store::put('smart-picks', $all, $rev);
	}
	return undef;
}

# --- the cache: a file in <prefs>/plugin/, as the server's data/cache/smart-cache.json ---
sub _cacheFile { catfile(Slim::Utils::Prefs::dir(), 'plugin', 'mallard-smart-cache.json') }
sub _cache {
	return $cache if $cache;
	my $f = _cacheFile();
	my $d;
	if (-s $f && open(my $fh, '<:raw', $f)) { $d = eval { local $/; JSON::XS->new->utf8->decode(<$fh>) }; close $fh }
	return $cache = ref $d eq 'HASH' ? $d : {};
}
sub _saveSoon {
	return if $saveDue++;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.4, sub {
		$saveDue = 0;
		my $f = _cacheFile();
		if (open(my $fh, '>:raw', "$f.tmp")) { print $fh JSON::XS->new->utf8->encode(_cache()); close $fh; rename "$f.tmp", $f }
	});
}
sub cacheGet { Plugins::MallardHelper::SmartCache::get(_cache(), shift, _now()) }
sub cacheSet { my ($k, $v) = @_; Plugins::MallardHelper::SmartCache::set(_cache(), $k, $v, _now()); _saveSoon(); $v }
sub cachePrune { _saveSoon() if Plugins::MallardHelper::SmartCache::prune(_cache(), _now()) }

# --- the reads ---
# The world's most-listened artists as artist keys, to [cb]: a hash, or undef (no chart: never cached).
sub hubSet {
	my $cb = shift;
	my $done = sub { my $rows = shift; my %h = map { (Plugins::MallardHelper::Search::artistKey($_->{name}) // '' => 1) } grep { ref $_ eq 'HASH' && Plugins::MallardHelper::JS::truthy($_->{name}) } @$rows; delete $h{''}; $cb->(\%h) };
	my ($hit, $rows) = cacheGet('hubs');
	return $done->($rows || []) if $hit;
	Plugins::MallardHelper::Web::getJson("$LB_STATS?count=1000&range=all_time", {}, 25, sub {
		my ($j, $err) = @_;
		unless ($j) { _note("hub chart failed: $err"); return $cb->(undef) }
		$done->(cacheSet('hubs', Plugins::MallardHelper::SmartFetch::topRowsOf($j)));
	});
}

# The MusicBrainz id of artist [name] (its row must BE the name), to [cb]: the id or undef; kept for the run, misses too.
sub artistMbid {
	my ($name, $cb) = @_;
	my $nm = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($name) ? Plugins::MallardHelper::JS::str($name) : '');
	return $cb->(undef) unless length $nm;
	my $k = Plugins::MallardHelper::Search::artistKey($nm); $k = lc $nm unless defined $k && length $k;
	return $cb->($mbids{$k}) if exists $mbids{$k};
	my $q = Plugins::MallardHelper::JS::encodeURIComponent('artist:"' . Plugins::MallardHelper::MusicBrainz::quote($nm) . '"');
	Plugins::MallardHelper::MusicBrainz::get("$Plugins::MallardHelper::MusicBrainz::ARTIST_BASE/?query=$q&fmt=json&limit=5", sub {
		my $j = shift;
		my $hit = Plugins::MallardHelper::SmartFetch::artistHit(ref $j eq 'HASH' && ref $j->{artists} eq 'ARRAY' ? $j->{artists} : [], $nm);
		$mbids{$k} = $hit && Plugins::MallardHelper::JS::truthy($hit->{id}) ? Plugins::MallardHelper::JS::str($hit->{id}) : undef;
		$cb->($mbids{$k});
	});
}

# Similar artists for [ids], each seed cached (only when the answer named it), to [cb]: the rows.
sub similarRows {
	my ($ids, $cb) = @_;
	my (@out, @ask);
	for my $id (@$ids) { my ($hit, $rows) = cacheGet("sim:$id"); if ($hit) { push @out, @{ $rows || [] } } else { push @ask, $id } }
	return $cb->(\@out) unless @ask;
	my @asked = @ask;
	my @batches; push @batches, [ splice @ask, 0, LB_BATCH ] while @ask;
	my @all;
	my $next; $next = sub {
		my $b = shift @batches;
		unless ($b) {
			undef $next;
			my %by;
			for (@all) { push @{ $by{ $_->{seed} } }, $_ if length $_->{seed} }
			for my $id (@asked) { next unless $by{$id}; cacheSet("sim:$id", $by{$id}); push @out, @{ $by{$id} } }   # only what was answered
			return $cb->(\@out);
		}
		my $qs = join('&', (map { 'artist_mbids=' . Plugins::MallardHelper::JS::encodeURIComponent($_) } @$b), 'algorithm=' . LB_ALGORITHM);
		Plugins::MallardHelper::Web::getJson("$LB_BASE?$qs", {}, 25, sub { my ($j, $err) = @_; if ($j) { push @all, @{ Plugins::MallardHelper::SmartFetch::similarRowsOf($j) } } else { _note("similar batch failed (" . @$b . " seeds): $err") } $next->() });
	};
	$next->();
}

# Everything the owner already has, as artist keys, to [cb]: the library, the app's favourites, Qobuz's (best-effort).
sub libraryArtists {
	my ($ix, $cb) = @_;
	my %out;
	my $add = sub { $out{ $_->{k} } = 1 for grep { defined $_->{k} && length $_->{k} } @{ Plugins::MallardHelper::Search::splitArtistNames(shift // '') } };
	$add->($_->{subtitle}) for @{ $ix->{records} || [] };
	my ($fav) = Plugins::MallardHelper::Store::doc('favourites');
	$add->($_->{artist}) for @{ Plugins::MallardHelper::Favourites::rowsOf($fav) };
	Plugins::MallardHelper::ApiServices::services(0, sub {
		my ($q) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] };
		return $cb->(\%out) unless $q && Plugins::MallardHelper::JS::truthy($q->{usable});
		Plugins::MallardHelper::ApiQobuz::favourites(0, sub { my $f = shift; $add->(Plugins::MallardHelper::StreamingLib::rowArtist($_->{artist})) for values %{ ($f && $f->{byKey}) || {} }; $cb->(\%out) });
	});
}

# An artist's album on a service, for the build, cached a week (a miss too; an error not): to [cb] the find or undef.
sub resolveAlbum {
	my ($name, $pid, $cb) = @_;
	my $key = 'alb:' . (Plugins::MallardHelper::Search::artistKey($name) // '');
	my ($hit, $v) = cacheGet($key);
	return $cb->($v) if $hit;
	Plugins::MallardHelper::SmartSources::resolve($name, $pid, sub {
		my ($found, $failed) = @_;
		return $cb->(undef) if !$found && $failed;
		cacheSet($key, $found ? { %$found, favItemId => undef } : undef);
		$cb->($found);
	});
}

# --- the build ---
# ONE gate: on, no server mirroring, not building, the day not tried unless [force]. True when a build started.
sub kick {
	my ($day, $force) = @_;
	return 0 unless enabled() && !Plugins::MallardHelper::Store::mirrored();
	$day ||= dayKey();
	return 0 if $building;
	return 0 if !$force && Plugins::MallardHelper::SmartStore::attempted((picksDoc())[0], $day);
	build($day);
	return 1;
}

# Today's set discarded and built again; while a build runs, once it ends.
sub rebuild {
	my $t = shift;
	return { ok => \1, building => \0 } unless enabled();
	if ($building) { $again = $t || $again eq 'tuned' ? 'tuned' : 'again'; return { ok => \1, building => \1 } }
	my $day = dayKey();
	changePicks(sub { Plugins::MallardHelper::SmartStore::deleteDay($_[0], $day, $_[1]) });
	$tuned = $t ? 1 : 0;
	my $b = kick($day, 1);
	$tuned = 0 unless $b;
	return { ok => \1, building => ($b ? \1 : \0) };
}

sub _mark { my ($day, $info) = @_; changePicks(sub { Plugins::MallardHelper::SmartStore::markAttempt($_[0], $day, $info, $_[1]) }) }

sub _each {   # [list] one at a time: [fn]->($item, $next), $next->(1) to stop; then [done]
	my ($list, $fn, $done) = @_;
	my @l = @$list;
	my $next; $next = sub { my $stop = shift; my $x = shift @l; if ($stop || !defined $x) { undef $next; return $done->() } $fn->($x, $next) };
	$next->();
}

sub build {
	my $day = shift;
	return if $building;
	$building = 1;
	my $t0 = time();
	my $hr = Time::HiRes::time();
	my $end = sub {
		Plugins::MallardHelper::Perf::job('Smart Picks build', Time::HiRes::time() - $hr);
		$building = 0; $tuned = 0;
		if ($again) { my $t = $again eq 'tuned'; $again = ''; changePicks(sub { Plugins::MallardHelper::SmartStore::deleteDay($_[0], $day, $_[1]) }); $tuned = $t ? 1 : 0; kick($day, 1) }
	};
	my $ok = eval {
		cachePrune();
		my $pid = _player();
		return _note('no connected player — deferring'), $end->(), 1 unless length $pid;
		Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift;
			return _note('no library index yet — deferring'), $end->() unless $ix && @{ $ix->{records} || [] };
			Plugins::MallardHelper::SmartSources::services($pid, sub {
				return _mark($day, { picks => 0, reason => 'no service' }), _note('no usable streaming service (Qobuz, TIDAL…) — nothing to resolve against'), $end->() unless @{ shift() };
				hubSet(sub {
					my $hubs = shift;
					return _note('no hub chart — skipping (without it the seed policy inverts)'), $end->() unless $hubs && %$hubs;
					libraryArtists($ix, sub { _build($day, $pid, $ix, $hubs, shift, $t0, $end) });
				});
			});
		});
		1;
	};
	unless ($ok) { _note("build failed: $@"); _mark($day, { picks => 0, reason => "$@" }); $end->() }
}

sub _build {
	my ($day, $pid, $ix, $hubs, $library, $t0, $end) = @_;
	my $fail = sub { my $e = shift; _note("build failed: $e"); _mark($day, { picks => 0, reason => "$e" }); $end->() };
	my $tune = tune();
	my ($all) = picksDoc();
	my $sets = { library => $library, hubs => $hubs, blocked => Plugins::MallardHelper::SmartStore::blockedSet($all), seen => Plugins::MallardHelper::SmartStore::seenSet($all, _now()) };
	my $addTo = $tuned ? 'off' : addTo();   # a rebuild a Tune change asked for adds nothing
	my ($plays) = Plugins::MallardHelper::Store::doc('plays');
	my $chosen = Plugins::MallardHelper::SmartListen::seeds($ix->{records}, ref $plays eq 'ARRAY' ? $plays : [], $hubs, _now(), $tune, Plugins::MallardHelper::SmartAlgo::SEED_COUNT);
	my (@noMbid, @seedMbids, %seedName);
	_each($chosen->{seeds}, sub {
		my ($s, $next) = @_;
		artistMbid($s->{name}, sub { my $id = shift; if ($id) { push @seedMbids, $id; $seedName{$id} = $s->{name} } else { push @noMbid, $s->{name} } $next->() });
	}, sub { eval {
		return _mark($day, { picks => 0, reason => 'no seed mbids' }), _note('no seed artist could be resolved to a MusicBrainz id'), $end->() unless @seedMbids;
		similarRows(\@seedMbids, sub { eval {
			my $cands = Plugins::MallardHelper::SmartAlgo::collectSmartCandidates(shift, \%seedName);
			my $pool = Plugins::MallardHelper::SmartAlgo::diversifySmartCandidates(Plugins::MallardHelper::SmartAlgo::rankSmartCandidates(
				[ grep { !Plugins::MallardHelper::SmartAlgo::smartPickExcluded($_->{canon}, $sets) } @$cands ], $tune->{adventure}));
			splice @$pool, Plugins::MallardHelper::SmartAlgo::POOL_COUNT if @$pool > Plugins::MallardHelper::SmartAlgo::POOL_COUNT;
			my @picks; my $tries = 0;
			_each($pool, sub {
				my ($c, $next) = @_;
				return $next->(1) if @picks >= Plugins::MallardHelper::SmartAlgo::PICK_COUNT || $tries >= Plugins::MallardHelper::SmartAlgo::MAX_RESOLVES;
				$tries++;
				resolveAlbum($c->{name}, $pid, sub {
					my $alb = shift or return $next->();
					my $rec = { kind => 'adjacent', mbid => $c->{mbid}, artist => $c->{name}, canon => $c->{canon}, album => $alb->{album}, image => $alb->{image}, genre => '',
						service => $alb->{service}, url => $alb->{url}, image_key => $alb->{image_key}, seedNames => $c->{seedNames}, seeds => $c->{seedNames} };
					$rec->{reason} = Plugins::MallardHelper::SmartAlgo::smartPickReason($rec);
					delete $rec->{seedNames};
					push @picks, $rec;
					return $next->() if $addTo eq 'off';
					Plugins::MallardHelper::SmartSources::autoAdd($addTo, $pid, $alb, $next);
				});
			}, sub { _stretch($day, $pid, $sets, $chosen, $cands, $pool, \@picks, \$tries, \@noMbid, \@seedMbids, $tune, $t0, $end, $fail) });
			1 } or $fail->($@) });
		1 } or $fail->($@) });
}

# The stretch pick: two hops out, then the day written.
sub _stretch {
	my ($day, $pid, $sets, $chosen, $cands, $pool, $picks, $tries, $noMbid, $seedMbids, $tune, $t0, $end, $fail) = @_;
	my $budget = Plugins::MallardHelper::SmartAlgo::MAX_RESOLVES + Plugins::MallardHelper::SmartAlgo::MAX_STRETCH_ROSTER;
	my ($why, $field) = ('no near neighbours to step beyond', 0);
	my %near = %{ $sets->{library} };
	$near{ $_->{canon} } = 1 for grep { Plugins::MallardHelper::JS::truthy($_->{canon}) } @{ $chosen->{seeds} }, @$cands;
	my @hop1 = grep { Plugins::MallardHelper::JS::truthy($_->{mbid}) } @$pool;
	splice @hop1, Plugins::MallardHelper::SmartAlgo::STRETCH_HOP1 if @hop1 > Plugins::MallardHelper::SmartAlgo::STRETCH_HOP1;
	my $write = sub { eval {
		my $got = grep { $_->{kind} eq 'stretch' } @$picks;
		my $written = changePicks(sub { Plugins::MallardHelper::SmartStore::writeDay($_[0], $day, $picks, $_[1]) }) || [];
		cacheSet('why', Plugins::MallardHelper::SmartListen::whyOfBuild($day, $chosen, $noMbid, $tune, $written, _now()));
		_mark($day, $got ? { picks => 0 + @$written } : { picks => 0 + @$written, stretch => $why });
		_note('built ' . @$written . " picks for $day (" . @$seedMbids . " seeds, $$tries resolves, " . (time() - $t0) . 's)' . ($got ? '' : " — no stretch pick: $why [hop1 " . @hop1 . ", hop2 field $field]"));
		$end->();
		1 } or $fail->($@) };
	return $write->() unless @hop1;
	my %via = map { ($_->{mbid} => $_->{name}) } @hop1;
	similarRows([ map { $_->{mbid} } @hop1 ], sub {
		my $f = Plugins::MallardHelper::SmartAlgo::rankStretchCandidates([ grep { !Plugins::MallardHelper::SmartAlgo::smartPickExcluded($_->{canon}, $sets) }
			@{ Plugins::MallardHelper::SmartAlgo::collectStretchCandidates(shift, \%via, \%near) } ]);
		$field = 0 + @$f;
		$why = @$f ? "no artist's album found on a streaming service" : "nothing two steps out that isn't already known";
		my @roster = @$f; splice @roster, Plugins::MallardHelper::SmartAlgo::MAX_STRETCH_ROSTER if @roster > Plugins::MallardHelper::SmartAlgo::MAX_STRETCH_ROSTER;
		_each(\@roster, sub {
			my ($c, $next) = @_;
			if ($$tries >= $budget) { $why = 'resolve budget spent on the adjacent picks'; return $next->(1) }
			$$tries++;
			resolveAlbum($c->{name}, $pid, sub {
				my $alb = shift or return $next->();
				my $rec = { kind => 'stretch', mbid => $c->{mbid}, artist => $c->{name}, canon => $c->{canon}, album => $alb->{album}, image => $alb->{image}, genre => '',
					service => $alb->{service}, url => $alb->{url}, image_key => $alb->{image_key}, viaNames => $c->{viaNames} };
				$rec->{reason} = Plugins::MallardHelper::SmartAlgo::smartPickReason($rec);
				delete $rec->{viaNames};
				push @$picks, $rec;
				$next->(1);
			});
		}, $write);
	});
}

# --- the clock ---
sub init { $log = shift; Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 600, \&_tick) }   # the first look in ten minutes, as the server's interval
sub _tick {
	return if Plugins::MallardHelper::Nested::later(\&_tick);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 600, \&_tick);
	return unless enabled() && length _player();
	return if (localtime)[2] < hour();
	Plugins::MallardHelper::Index::ready(sub { my $ix = shift; kick(dayKey(), 0) if $ix && @{ $ix->{records} || [] } });
}

1;
