package Plugins::MallardHelper::ApiServices;

# THE STREAMING SERVICES, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET /mallard/api/services[?refresh=1]   { services, connected, known }: which Lyrion has, which are signed in
#   GET /mallard/api/library/online         the streaming albums in the library, and why there may be none
#   POST /mallard/api/library/online/clear { tag }   a removed service's albums taken out of Lyrion's library (item 159)
# Each service is asked as the server asks it (lib/lms.js serviceStatus): `can <tag> items ?`, then its root menu with a
# player (every `<tag> items` needs one). Kept five minutes; a probe that fails (no answer in time, or Lyrion not
# running the command) keeps what was known and is tried again within a minute; for two minutes after Lyrion starts, a
# menu that comes back empty with no sign-in prompt is a plugin still starting, not an answer (Services.pm decide).

use strict;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Services;
use Plugins::MallardHelper::Leftovers;

use constant TTL => 5 * 60;
use constant RETRY => 60;
use constant SETTLE => 2 * 60;
use constant SETTLE_RETRY => 10;
use constant WAIT => 10;   # seconds a service's menu has to answer

my %cache = (at => 0, ttl => TTL, list => undef);
my ($settleUntil, @waiting, $probing) = (time() + SETTLE);   # Lyrion just started: its plugins may still be starting

sub routes { ('services' => \&_services, 'library/online' => \&_online) }
sub posts { ('library/online/clear' => \&_clear) }
sub forget { $cache{at} = 0 }   # a plugin changed: asked again (lms-settings-routes changed())

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _ask { my $r = eval { Slim::Control::Request::executeRequest(@_) }; $r && !$r->isStatusError ? $r : undef }

sub _player { my ($c) = grep { $_ } Slim::Player::Client::clients(); $c }

# One service's state, to [cb]: as lib/lms.js serviceStatus.
sub _status {
	my ($tag, $client, $cb) = @_;
	my $c = _ask(undef, ['can', $tag, 'items', '?']);
	my $v = $c ? $c->getResult('_can') : undef;
	my $can = defined $v ? ("$v" eq '1' ? 1 : 0) : undef;
	return $cb->({ tag => $tag, installed => \0, usable => \0, notice => undef }) if defined $can && !$can;
	my $answered;
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($tag, \&_late); $cb->(@_) };
	my $failed = sub { $once->({ tag => $tag, installed => ($can ? \1 : \0), usable => \0, notice => shift, failed => \1 }) };
	Slim::Utils::Timers::setTimer($tag, time() + WAIT, \&_late, sub { $failed->('The service did not answer in time') });
	my $r = eval { Slim::Control::Request::executeRequest($client, [$tag, 'items', 0, 20, 'menu:1'], sub {
		my $req = shift;
		return $failed->('The service could not be asked') if $req->isStatusError;
		$once->(Plugins::MallardHelper::Services::rootStatus($tag, $req->getResults || {}));
	}) };
	$failed->('Lyrion could not run the service\'s menu') if !$r || $r->isStatusError;   # not dispatchable: the plugin isn't there (the server sees its socket closed)
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub _probe {
	my $client = _player();
	return _settle(undef) unless $client;   # no player: the menus can't be asked; nothing is known that wasn't
	my $a = _ask(undef, ['apps', 0, 200]);
	my @apps = grep { $_->{tag} } map { +{ tag => do { (my $t = '' . ($_->{cmd} // '')) =~ s/^\s+|\s+$//g; $t }, name => do { (my $n = '' . ($_->{name} // $_->{cmd} // '')) =~ s/^\s+|\s+$//g; $n } } }
		@{ ($a && ($a->getResult('appss_loop') || $a->getResult('apps_loop'))) || [] };
	my %names = map { ($_->{tag} => $_->{name}) } @apps;
	my $tags = Plugins::MallardHelper::Services::tagsOf(\@apps);
	my @results;
	my $left = @$tags;
	for my $i (0 .. $#$tags) {
		_status($tags->[$i], $client, sub {
			$results[$i] = shift;
			return if --$left;
			_settle(Plugins::MallardHelper::Services::decide($tags, \@results, $cache{list} || [], \%names, time() < $settleUntil));
		});
	}
}

# A probe's answer kept (undef: couldn't tell), and everyone waiting told.
sub _settle {
	my $r = shift;
	if ($r) { %cache = (at => time(), ttl => (!${ $r->{failed} } ? TTL : time() < $settleUntil ? SETTLE_RETRY : RETRY), list => $r->{list}) }
	$probing = 0;
	my @w = splice @waiting;
	$_->($cache{list} || []) for @w;
}

# The services to [cb]: what is kept while fresh; stale, what is kept now and a probe behind it; none, or [force], the probe.
sub services {
	my ($force, $cb) = @_;
	my $fresh = $cache{list} && $cache{at} && time() - $cache{at} < $cache{ttl};
	return $cb->($cache{list}) if !$force && $fresh;
	if ($force || !$cache{list}) { push @waiting, $cb } else { $cb->($cache{list}) }
	return if $probing++;
	_probe();
}

sub _services {
	my ($q, $done) = @_;
	services((_q($q->{refresh}) // '') eq '1', sub { $done->(200, { services => shift, connected => \1, known => (defined $cache{list} ? \1 : \0) }) });
}

sub _pref { my $r = _ask(undef, ['pref', shift, '?']) or return undef; my $v = $r->getResult('_p2'); defined $v && "$v" ne '' ? "$v" : undef }

sub _online {
	my ($q, $done) = @_;
	my ($olState, $qobuz, $tidal, $purchases) = map { _pref($_) } @Plugins::MallardHelper::Services::PREFS;
	services(0, sub {
		my $list = shift;
		Plugins::MallardHelper::Index::ready(sub {
			my $ix = shift;
			$done->(200, Plugins::MallardHelper::Services::onlineAnswer($ix ? $ix->{records} : [], { olState => $olState, qobuz => $qobuz, tidal => $tidal, purchases => $purchases }, $list, $ix ? $ix->{builtAt} : undef, defined $cache{list} ? 1 : 0));
		});
	});
}

sub _clear {
	my ($q, $done) = @_;
	my $tag = _q($q->{tag});
	Plugins::MallardHelper::Leftovers::clear(defined $tag && !ref $tag ? "$tag" : '', sub {
		my $r = shift;
		forget();
		return $done->(200, $r) unless $r->{error};
		# the words in `error`, as every answer the apps show (Mallard's Transport, online-clear.js), the reason beside them
		$done->($r->{error} eq 'unknown' ? 400 : 409, { error => $r->{why} // $r->{error}, reason => $r->{error} });
	});
}

1;
