package Plugins::MallardHelper::ApiLbForYou;

# HOME'S LISTENBRAINZ ROWS, SERVED BY LYRION (bug-list item 70, Step 3): a port of lib/lbforyou.js —
#   GET /mallard/api/home/lbforyou?zone=   the releases of ListenBrainz Fresh Releases' own For You list
#   GET /mallard/api/home/lbnew?zone=      its All Releases for THIS week (its week row known by its picture)
# walked through the MPP's engine as the Apps screen opens it (its top page, its folders, the tile named by its picture,
# never a translated word), so each release keeps its token. Kept two minutes per player. Never its Material shelf.

use strict;
use Plugins::MallardHelper::JS;

use constant TAG => 'listenbrainzfreshreleases';
use constant FOR_YOU => 'For You';
use constant ROWS => 40;
use constant KEEP => 2 * 60;
my %TITLE = (lbforyou => FOR_YOU, lbnew => 'New Releases');
my %kept;   # "which|player" → { at, value }

sub routes { ('home/lbforyou' => sub { _route('lbforyou', @_) }, 'home/lbnew' => sub { _route('lbnew', @_) }) }

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _isNode { my $r = shift; ($r->{kind} // '') eq 'node' && _t($r->{go}) ? 1 : 0 }

# A feed's tile: For You by the name its picture gives it; This Week by its picture; else (lbnew) All Releases stands in.
sub isFeed { my ($which, $r) = @_; return 0 unless _isNode($r); $which eq 'lbforyou' ? (($r->{title} // '') eq FOR_YOU ? 1 : 0) : (Plugins::MallardHelper::JS::str($r->{image_path} // '') =~ /allrel-this-week\./i ? 1 : 0) }
sub standIn { my ($which, $r) = @_; $which eq 'lbnew' && _isNode($r) && ($r->{title} // '') eq 'All Releases' ? 1 : 0 }
# The album tiles of a feed's page.
sub tiles { my $rows = shift; my @t = grep { !_t($_->{line}) && ($_->{kind} // '') ne 'text' && (_t($_->{go}) || _t($_->{album})) } @$rows; splice @t, ROWS if @t > ROWS; \@t }

sub _browse {
	my ($token, $pid, $count, $cb) = @_;
	my $act = Plugins::MallardHelper::ApiApps::_lookup($token) or return $cb->(undef);
	Plugins::MallardHelper::ApiApps::run($act, $pid, 0, $count, sub { my $v = shift; $cb->($v ? ($v->{menu}{rows} || []) : undef) });
}

# The feed for [pid], to [cb]: { installed, title, page, rows }, or undef when the plugin didn't answer.
sub forYou {
	my ($pid, $which, $cb) = @_;
	my $title = $TITLE{$which};
	Plugins::MallardHelper::ApiApps::list($pid, 0, sub {
		my ($app) = grep { $_->{tag} eq TAG } @{ shift->{apps} || [] };
		return $cb->({ installed => \0, title => $title, page => undef, rows => [] }) unless $app;
		Plugins::MallardHelper::ApiApps::run($app->{go}, $pid, 0, 100, sub {
			my $v = shift or return $cb->(undef);
			my $top = $v->{menu}{rows} || [];
			my %read;
			# the first row [test] picks: on the top page, else inside its folders, read as far as needed
			my $look = sub {
				my ($test, $then) = @_;
				my ($hit) = grep { $test->($_) } @$top;
				return $then->($hit) if $hit;
				my @folders = grep { _isNode($_) } @$top;
				my $next; $next = sub {
					my $f = shift @folders or do { undef $next; return $then->(undef) };
					my $find = sub { my ($h) = grep { $test->($_) } @{ $read{ $f->{go} } }; $h ? do { undef $next; $then->($h) } : $next->() };
					return $find->() if $read{ $f->{go} };
					_browse($f->{go}, $pid, 100, sub { my $rows = shift or do { undef $next; return $then->(undef, 1) }; $read{ $f->{go} } = $rows; $find->() });
				};
				$next->();
			};
			$look->(sub { isFeed($which, shift) }, sub {
				my ($page, $failed) = @_;
				return $cb->(undef) if $failed;
				my $open = sub {
					my $p = shift or return $cb->({ installed => \1, title => $title, page => undef, rows => [] });
					_browse($p->{go}, $pid, ROWS, sub { my $rows = shift or return $cb->(undef); $cb->({ installed => \1, title => $title, page => $p->{go}, rows => tiles($rows) }) });
				};
				return $open->($page) if $page;
				return $open->(undef) unless $which eq 'lbnew';
				$look->(sub { standIn($which, shift) }, sub { my ($p, $f) = @_; $f ? $cb->(undef) : $open->($p) });
			});
		});
	});
}

sub _route {
	my ($which, $q, $done) = @_;
	my $zone = ref $q->{zone} eq 'ARRAY' ? $q->{zone}[0] : $q->{zone};
	my $pid = Plugins::MallardHelper::ApiApps::player($zone);
	my $k = $kept{"$which|$pid"};
	return $done->(200, $k->{value}) if $k && time() - $k->{at} < KEEP;
	forYou($pid, $which, sub {
		my $value = shift or return $done->(503, { error => "ListenBrainz Fresh Releases didn\x{2019}t answer", unavailable => \1 });
		$kept{"$which|$pid"} = { at => time(), value => $value };
		$done->(200, $value);
	});
}

# For the parity test.
sub _pure { my ($which, $rows) = @_; { feed => [ map { isFeed($which, $_) } @$rows ], stand => [ map { standIn($which, $_) } @$rows ], tiles => tiles($rows) } }

1;
