package Plugins::MallardHelper::ApiUpdate;

# MALLARD'S OWN UPDATE, FROM INSIDE LYRION (bug-list item 70, Step 5) — the server's /api/update routes in the updater's
# shape (lib/updater.js getStatus + lib/build.js updateStatus), but the update is LYRION'S: the version a repository in
# its list offers for MallardHelper (the website's, lms/helper's repo), downloaded by Lyrion's PluginDownloader, applied
# when Lyrion restarts. No Docker image is pulled and nothing is fetched by the plugin itself.
#   GET  /mallard/api/update/status   { available, latest, current, notes, url, isDowngrade, checkedAt, error, apply, viaLauncher, channel, is_docker }
#   POST /mallard/api/update/check    the same, Lyrion's repositories read again now
#   POST /mallard/api/update/apply    { ok, status } at once; then downloading → restarting (Lyrion restarts), or error

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::LmsPlugins;

use constant SELF => 'MallardHelper';
my %apply = (phase => 'idle', error => undef, version => undef);

sub routes { ('update/status' => \&_status) }
sub posts { ('update/check' => \&_check, 'update/apply' => \&_apply) }

# The status from one read of Lyrion's plugins ([page]).
sub status {
	my $page = shift;
	my $v = Plugins::MallardHelper::Plugin::VERSION();
	my ($u) = grep { $_->{name} eq SELF } @{ $page->{updates} || [] };
	my %a = %apply;
	%a = (phase => 'restarting', error => undef, version => $a{version}) if $a{phase} ne 'error' && $page->{restart} && Plugins::MallardHelper::LmsPlugins::waits(SELF);
	return { available => ($u ? \1 : \0), latest => ($u ? $u->{version} : $v), current => $v, notes => ($u && length $u->{desc} ? $u->{desc} : undef), url => undef,
		isDowngrade => \0, checkedAt => int(Time::HiRes::time() * 1000),
		error => ($page->{risk} ? "Lyrion's plugin warning hasn't been accepted: accept it in Settings \x{2192} Plugins" : undef),
		apply => { %a }, viaLauncher => \0, channel => 'release', is_docker => \0, via => 'lyrion' };   # via: no Docker banner in Lyrion
}

sub _status { my ($q, $done) = @_; Plugins::MallardHelper::LmsPlugins::page(undef, sub { $done->(200, status(shift)) }) }

sub _check {
	my ($q, $done) = @_;
	eval { my $c = Slim::Utils::Cache->new; $c->remove($_ . '_XML') for @{ Plugins::MallardHelper::LmsPlugins::repos() } };   # read again, not Lyrion's 5-minute copy
	_status($q, $done);
}

sub _apply {
	my ($q, $done) = @_;
	return $done->(409, { error => 'Already updating', status => undef }) if $apply{phase} eq 'downloading';
	Plugins::MallardHelper::LmsPlugins::page(undef, sub {
		my $page = shift;
		my $st = status($page);
		return $done->(409, { error => 'No update available', status => $st }) unless ${ $st->{available} };
		%apply = (phase => 'downloading', error => undef, version => $st->{latest});
		$done->(200, { ok => \1, status => status($page) });
		Plugins::MallardHelper::LmsPlugins::page({ name => SELF, action => 'update', kind => 'install' }, sub {
			my $after = shift;
			unless (Plugins::MallardHelper::LmsPlugins::waits(SELF)) { %apply = (phase => 'error', error => "Lyrion couldn't download the update", version => $st->{latest}); return }
			%apply = (phase => 'restarting', error => undef, version => $st->{latest});
			Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, sub { eval { Slim::Web::Settings::Server::Plugins->restartServer({ restart => 1 }, 1) } });
		});
	});
}

1;
